"""Authentication & Employee Self-Registration service with live telemetry & FK-safe device resolution."""

import logging
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.enums import AlertSource, UserStatus
from app.core.exceptions import AppException
from app.core.security import (
    create_access_token,
    create_mfa_pending_token,
    create_password_reset_token,
    decode_token,
    dummy_verify_password,
    generate_refresh_token,
    hash_opaque_token,
    hash_password,
    validate_password_strength,
    verify_password,
)
from app.database.base import utc_now
from app.models.auth import UserSession
from app.models.iam import Role, UserRole
from app.models.user import User
from app.schemas.auth import (
    ForgotPasswordResponse,
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    RegisterResponse,
    TokenRefreshResponse,
    UserSummary,
)

logger = logging.getLogger("zerotrust.auth")

DEFAULT_EMPLOYEE_ROLE = "Employee"


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


class AuthService:
    """Core authentication workflows using the Shared User Model."""

    _device_service: Any = None
    _analytics_service: Any = None
    _monitoring_service: Any = None

    @classmethod
    def configure_services(
        cls,
        *,
        device_service: Any = None,
        analytics_service: Any = None,
        monitoring_service: Any = None,
    ) -> None:
        """Wire in-process Device Trust, UBA, and Security Monitoring services."""
        if device_service is not None:
            cls._device_service = device_service
        if analytics_service is not None:
            cls._analytics_service = analytics_service
        if monitoring_service is not None:
            cls._monitoring_service = monitoring_service

    @classmethod
    def _resolve_device_id(
        cls,
        db: Session,
        *,
        user_id: UUID,
        raw_device_id: str | None,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> UUID | None:
        """Resolve a browser `client_device_uuid` into a valid `devices.id` UUID.

        Prevents PostgreSQL `fk_sessions_device_id_devices` violations by never
        writing an unregistered client UUID directly into `sessions.device_id`.
        """
        if not raw_device_id or not raw_device_id.strip():
            return None
        if cls._device_service is None:
            return None
        try:
            result = cls._device_service.get_device_trust(
                db,
                user_id,
                raw_device_id.strip(),
                ip_address=ip_address,
                user_agent=user_agent,
                auto_record_unknown=True,
            )
            return result.device_id
        except TypeError:
            result = cls._device_service.get_device_trust(db, user_id, raw_device_id.strip())
            return result.device_id
        except Exception:
            logger.warning("auth_device_resolution_failed", exc_info=False)
            return None

    @classmethod
    def _emit_login_attempt(
        cls,
        db: Session,
        *,
        user_id: UUID | None,
        email_attempted: str,
        device_id: UUID | None,
        success: bool,
        failure_reason: str | None,
        ip_address: str | None,
        user_agent: str | None,
    ) -> None:
        if cls._analytics_service is None:
            return
        try:
            cls._analytics_service.record_login_attempt(
                db,
                user_id=user_id,
                email_attempted=email_attempted,
                device_id=device_id,
                success=success,
                failure_reason=failure_reason,
                ip_address=ip_address,
                user_agent=user_agent,
            )
        except Exception:
            logger.warning("auth_login_telemetry_failed", exc_info=False)

    @classmethod
    def _emit_user_activity(
        cls,
        db: Session,
        *,
        user_id: UUID,
        device_id: UUID | None,
        action: str,
        outcome: str,
        ip_address: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        if cls._analytics_service is None:
            return
        try:
            cls._analytics_service.record_user_activity(
                db,
                user_id=user_id,
                device_id=device_id,
                action=action,
                resource_code="auth",
                outcome=outcome,
                ip_address=ip_address,
                metadata=metadata or {},
            )
        except Exception:
            logger.warning("auth_activity_telemetry_failed", exc_info=False)

    @classmethod
    def _emit_security_event(
        cls,
        db: Session,
        *,
        event_type: str,
        severity: str,
        summary: str,
        user_id: UUID | None = None,
        device_id: UUID | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        if cls._monitoring_service is None:
            return
        try:
            cls._monitoring_service.record_access_decision(
                db,
                {
                    "event_type": event_type,
                    "source": AlertSource.AUTH.value,
                    "severity": severity,
                    "user_id": user_id,
                    "device_id": device_id,
                    "summary": summary,
                    "details": details or {},
                },
            )
        except Exception:
            logger.warning("auth_security_event_failed", exc_info=False)

    @classmethod
    def _emit_audit_log(
        cls,
        db: Session,
        *,
        actor_id: UUID | None,
        action: str,
        target_type: str,
        target_id: str | None,
        metadata: dict[str, Any] | None = None,
        alert_source: AlertSource | None = None,
    ) -> None:
        if cls._monitoring_service is None:
            return
        try:
            cls._monitoring_service.record_audit_log(
                db,
                actor_id=actor_id,
                action=action,
                target_type=target_type,
                target_id=target_id,
                metadata=metadata,
                alert_source=alert_source,
            )
        except Exception:
            logger.warning("auth_audit_log_failed", exc_info=False)

    @staticmethod
    def get_user_roles(db: Session, user_id: UUID) -> list[str]:
        stmt = (
            select(Role.name)
            .join(UserRole, UserRole.role_id == Role.id)
            .where(UserRole.user_id == user_id)
            .order_by(Role.name.asc())
        )
        return list(db.scalars(stmt).all())

    @staticmethod
    def _ensure_employee_role(db: Session) -> Role:
        role = db.scalar(select(Role).where(Role.name == DEFAULT_EMPLOYEE_ROLE))
        if role is None:
            role = Role(
                name=DEFAULT_EMPLOYEE_ROLE,
                description="Default least-privilege company employee role.",
                is_system=True,
            )
            db.add(role)
            db.flush()
        return role

    @classmethod
    def to_user_summary(cls, db: Session, user: User, roles: list[str] | None = None) -> UserSummary:
        resolved_roles = roles if roles is not None else cls.get_user_roles(db, user.id)
        return UserSummary(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            department=user.department,
            status=user.status,
            mfa_enabled=user.mfa_enabled,
            roles=resolved_roles,
            last_login_at=user.last_login_at,
            created_at=user.created_at,
        )

    @classmethod
    def register_employee(cls, db: Session, payload: RegisterRequest) -> RegisterResponse:
        normalized_email = payload.email.strip().lower()
        validate_password_strength(payload.password)

        existing = db.scalar(select(User).where(User.email == normalized_email))
        if existing is not None:
            raise AppException(
                code="EMAIL_ALREADY_REGISTERED",
                message="An account with this email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            )

        user = User(
            email=normalized_email,
            password_hash=hash_password(payload.password),
            full_name=payload.full_name.strip(),
            department=payload.department.strip() if payload.department else None,
            status=UserStatus.ACTIVE,
            mfa_enabled=False,
        )
        db.add(user)
        db.flush()

        employee_role = cls._ensure_employee_role(db)
        db.add(UserRole(user_id=user.id, role_id=employee_role.id))
        db.commit()
        db.refresh(user)

        cls._emit_audit_log(
            db,
            actor_id=user.id,
            action="employee_registered",
            target_type="user",
            target_id=str(user.id),
            metadata={"email": user.email, "department": user.department, "role": employee_role.name},
        )
        cls._emit_user_activity(
            db,
            user_id=user.id,
            device_id=None,
            action="employee_registered",
            outcome="SUCCESS",
            metadata={"department": user.department},
        )

        logger.info(
            "employee_registered",
            extra={"extra_fields": {"user_id": str(user.id), "department": user.department}},
        )

        return RegisterResponse(
            message="Account registered successfully.",
            user=cls.to_user_summary(db, user, roles=[employee_role.name]),
        )

    @classmethod
    def login(
        cls,
        db: Session,
        payload: LoginRequest,
        *,
        ip_address: str | None = None,
        user_agent: str | None = None,
        header_device_id: str | None = None,
    ) -> LoginResponse:
        settings = get_settings()
        normalized_email = payload.email.strip().lower()
        user = db.scalar(select(User).where(User.email == normalized_email))

        if user is None:
            dummy_verify_password(payload.password)
            cls._emit_login_attempt(
                db,
                user_id=None,
                email_attempted=normalized_email,
                device_id=None,
                success=False,
                failure_reason="INVALID_CREDENTIALS",
                ip_address=ip_address,
                user_agent=user_agent,
            )
            cls._emit_security_event(
                db,
                event_type="AUTH_LOGIN_FAILED",
                severity="MEDIUM",
                summary=f"Failed login attempt for unknown email '{normalized_email}'.",
                details={"email_attempted": normalized_email, "ip_address": ip_address},
            )
            raise AppException(
                code="INVALID_CREDENTIALS",
                message="Invalid email or password.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        now = utc_now()
        locked_until = _as_utc(user.locked_until)
        if locked_until is not None and locked_until > now:
            cls._emit_login_attempt(
                db,
                user_id=user.id,
                email_attempted=normalized_email,
                device_id=None,
                success=False,
                failure_reason="ACCOUNT_LOCKED",
                ip_address=ip_address,
                user_agent=user_agent,
            )
            cls._emit_security_event(
                db,
                event_type="AUTH_LOCKED_ACCOUNT_ATTEMPT",
                severity="HIGH",
                summary=f"Login attempted while account '{user.email}' is locked.",
                user_id=user.id,
                details={"ip_address": ip_address, "locked_until": locked_until.isoformat()},
            )
            raise AppException(
                code="ACCOUNT_LOCKED",
                message="Account is temporarily locked due to repeated failed login attempts.",
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                details={"locked_until": locked_until.isoformat()},
            )

        if user.status != UserStatus.ACTIVE:
            failure_code = f"ACCOUNT_{user.status.value}"
            cls._emit_login_attempt(
                db,
                user_id=user.id,
                email_attempted=normalized_email,
                device_id=None,
                success=False,
                failure_reason=failure_code,
                ip_address=ip_address,
                user_agent=user_agent,
            )
            cls._emit_security_event(
                db,
                event_type="AUTH_INACTIVE_ACCOUNT_LOGIN",
                severity="HIGH",
                summary=f"Blocked login attempt for {user.status.value} account '{user.email}'.",
                user_id=user.id,
                details={"status": user.status.value, "ip_address": ip_address},
            )
            raise AppException(
                code=failure_code,
                message="Account is not active. Contact an administrator.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if not verify_password(payload.password, user.password_hash):
            user.failed_login_attempts += 1
            triggered_lockout = False
            if user.failed_login_attempts >= settings.max_failed_login_attempts:
                user.locked_until = now + timedelta(minutes=settings.account_lockout_minutes)
                triggered_lockout = True
            db.commit()

            cls._emit_login_attempt(
                db,
                user_id=user.id,
                email_attempted=normalized_email,
                device_id=None,
                success=False,
                failure_reason="ACCOUNT_LOCKED" if triggered_lockout else "INVALID_CREDENTIALS",
                ip_address=ip_address,
                user_agent=user_agent,
            )
            if triggered_lockout:
                cls._emit_security_event(
                    db,
                    event_type="AUTH_ACCOUNT_LOCKED",
                    severity="HIGH",
                    summary=(
                        f"Account '{user.email}' locked after "
                        f"{user.failed_login_attempts} failed logins."
                    ),
                    user_id=user.id,
                    details={
                        "failed_attempts": user.failed_login_attempts,
                        "ip_address": ip_address,
                    },
                )
            else:
                cls._emit_security_event(
                    db,
                    event_type="AUTH_LOGIN_FAILED",
                    severity="MEDIUM",
                    summary=f"Failed login attempt for '{user.email}'.",
                    user_id=user.id,
                    details={
                        "failed_attempts": user.failed_login_attempts,
                        "ip_address": ip_address,
                    },
                )

            logger.warning(
                "login_failed",
                extra={
                    "extra_fields": {
                        "user_id": str(user.id),
                        "failed_attempts": user.failed_login_attempts,
                        "ip_address": ip_address,
                    }
                },
            )
            raise AppException(
                code="INVALID_CREDENTIALS",
                message="Invalid email or password.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        user.failed_login_attempts = 0
        user.locked_until = None

        raw_device_id = payload.device_id or header_device_id
        resolved_device_id = cls._resolve_device_id(
            db,
            user_id=user.id,
            raw_device_id=raw_device_id,
            ip_address=ip_address,
            user_agent=user_agent,
        )

        if user.mfa_enabled:
            db.commit()
            mfa_token, expires_in = create_mfa_pending_token(
                user_id=user.id,
                device_id=resolved_device_id,
            )
            cls._emit_user_activity(
                db,
                user_id=user.id,
                device_id=resolved_device_id,
                action="login_mfa_challenge",
                outcome="STEP_UP",
                ip_address=ip_address,
            )
            logger.info(
                "login_mfa_required",
                extra={"extra_fields": {"user_id": str(user.id), "ip_address": ip_address}},
            )
            return LoginResponse(
                mfa_required=True,
                token_type="mfa_pending",
                mfa_token=mfa_token,
                expires_in=expires_in,
                message="Multi-factor authentication verification required.",
            )

        user.last_login_at = now
        raw_refresh_token = generate_refresh_token()
        session = UserSession(
            user_id=user.id,
            device_id=resolved_device_id,
            refresh_token_hash=hash_opaque_token(raw_refresh_token),
            mfa_verified=False,
            ip_address=ip_address,
            user_agent=user_agent[:512] if user_agent else None,
            expires_at=now + timedelta(days=settings.refresh_token_expire_days),
        )
        db.add(session)
        db.commit()
        db.refresh(session)
        db.refresh(user)

        cls._emit_login_attempt(
            db,
            user_id=user.id,
            email_attempted=user.email,
            device_id=resolved_device_id,
            success=True,
            failure_reason=None,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        cls._emit_user_activity(
            db,
            user_id=user.id,
            device_id=resolved_device_id,
            action="user_login",
            outcome="ALLOW",
            ip_address=ip_address,
            metadata={"session_id": str(session.id)},
        )

        roles = cls.get_user_roles(db, user.id)
        access_token, expires_in = create_access_token(
            user_id=user.id,
            roles=roles,
            session_id=session.id,
            mfa_verified=session.mfa_verified,
        )

        logger.info(
            "login_succeeded",
            extra={
                "extra_fields": {
                    "user_id": str(user.id),
                    "session_id": str(session.id),
                    "ip_address": ip_address,
                }
            },
        )

        return LoginResponse(
            mfa_required=False,
            token_type="bearer",
            access_token=access_token,
            refresh_token=raw_refresh_token,
            expires_in=expires_in,
            user=cls.to_user_summary(db, user, roles=roles),
        )

    @classmethod
    def refresh_session(cls, db: Session, raw_refresh_token: str) -> TokenRefreshResponse:
        settings = get_settings()
        token_hash = hash_opaque_token(raw_refresh_token)
        session = db.scalar(select(UserSession).where(UserSession.refresh_token_hash == token_hash))
        now = utc_now()

        if session is None or session.revoked_at is not None:
            raise AppException(
                code="INVALID_REFRESH_TOKEN",
                message="Refresh token is invalid or has been revoked.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        expires_at = _as_utc(session.expires_at)
        if expires_at is not None and expires_at <= now:
            raise AppException(
                code="REFRESH_TOKEN_EXPIRED",
                message="Refresh token has expired.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        user = db.get(User, session.user_id)
        if user is None or user.status != UserStatus.ACTIVE:
            session.revoked_at = now
            db.commit()
            raise AppException(
                code="ACCOUNT_INACTIVE",
                message="Account is not active.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        # Rotate refresh token so the old token can never be replayed.
        new_raw_refresh = generate_refresh_token()
        session.refresh_token_hash = hash_opaque_token(new_raw_refresh)
        session.expires_at = now + timedelta(days=settings.refresh_token_expire_days)
        db.commit()

        roles = cls.get_user_roles(db, user.id)
        access_token, expires_in = create_access_token(
            user_id=user.id,
            roles=roles,
            session_id=session.id,
            mfa_verified=session.mfa_verified,
        )

        return TokenRefreshResponse(
            token_type="bearer",
            access_token=access_token,
            refresh_token=new_raw_refresh,
            expires_in=expires_in,
        )

    @classmethod
    def logout(cls, db: Session, session: UserSession) -> None:
        if session.revoked_at is None:
            session.revoked_at = utc_now()
            db.commit()
        cls._emit_audit_log(
            db,
            actor_id=session.user_id,
            action="user_logout",
            target_type="session",
            target_id=str(session.id),
        )
        cls._emit_user_activity(
            db,
            user_id=session.user_id,
            device_id=session.device_id,
            action="user_logout",
            outcome="SUCCESS",
            ip_address=session.ip_address,
            metadata={"session_id": str(session.id)},
        )
        logger.info(
            "session_revoked",
            extra={"extra_fields": {"user_id": str(session.user_id), "session_id": str(session.id)}},
        )

    @staticmethod
    def request_password_reset(db: Session, email: str) -> ForgotPasswordResponse:
        settings = get_settings()
        normalized_email = email.strip().lower()
        user = db.scalar(select(User).where(User.email == normalized_email))

        generic_message = (
            "If an active account with that email exists, password reset instructions have been issued."
        )

        if user is None or user.status != UserStatus.ACTIVE:
            return ForgotPasswordResponse(message=generic_message)

        reset_token = create_password_reset_token(user_id=user.id, password_hash=user.password_hash)
        logger.info(
            "password_reset_requested",
            extra={
                "extra_fields": {
                    "user_id": str(user.id),
                    "delivery_mode": "dev_stub" if settings.app_env != "production" else "unconfigured",
                }
            },
        )

        demo_token = reset_token if settings.app_env.lower() == "development" and settings.debug else None
        return ForgotPasswordResponse(message=generic_message, demo_reset_token=demo_token)

    @classmethod
    def reset_password(cls, db: Session, reset_token: str, new_password: str) -> None:
        validate_password_strength(new_password)
        payload = decode_token(reset_token, expected_type="password_reset")

        try:
            user_id = UUID(payload["sub"])
        except (KeyError, ValueError) as exc:
            raise AppException(
                code="INVALID_RESET_TOKEN",
                message="Password reset token is invalid.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        user = db.get(User, user_id)
        if user is None or user.status != UserStatus.ACTIVE:
            raise AppException(
                code="INVALID_RESET_TOKEN",
                message="Password reset token is invalid.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        expected_fp = hash_opaque_token(user.password_hash)[:24]
        if payload.get("pwd_fp") != expected_fp:
            raise AppException(
                code="RESET_TOKEN_ALREADY_USED",
                message="Password reset token has already been used or invalidated.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        now = utc_now()
        user.password_hash = hash_password(new_password)
        user.failed_login_attempts = 0
        user.locked_until = None

        # Revoke all active sessions after password reset.
        active_sessions = db.scalars(
            select(UserSession).where(
                UserSession.user_id == user.id,
                UserSession.revoked_at.is_(None),
            )
        ).all()
        for active_session in active_sessions:
            active_session.revoked_at = now

        db.commit()

        cls._emit_audit_log(
            db,
            actor_id=user.id,
            action="password_reset_completed",
            target_type="user",
            target_id=str(user.id),
            metadata={"revoked_sessions": len(active_sessions)},
        )
        cls._emit_user_activity(
            db,
            user_id=user.id,
            device_id=None,
            action="password_reset_completed",
            outcome="SUCCESS",
            metadata={"revoked_sessions": len(active_sessions)},
        )

        logger.info(
            "password_reset_completed",
            extra={"extra_fields": {"user_id": str(user.id), "revoked_sessions": len(active_sessions)}},
        )
