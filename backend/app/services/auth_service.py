"""Authentication & Employee Self-Registration service."""

import logging
from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.enums import UserStatus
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


def _parse_optional_uuid(raw_value: str | None) -> UUID | None:
    if not raw_value:
        return None
    try:
        return UUID(raw_value)
    except ValueError:
        return None


class AuthService:
    """Core authentication workflows using the Shared User Model."""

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
            raise AppException(
                code="INVALID_CREDENTIALS",
                message="Invalid email or password.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        now = utc_now()
        locked_until = _as_utc(user.locked_until)
        if locked_until is not None and locked_until > now:
            raise AppException(
                code="ACCOUNT_LOCKED",
                message="Account is temporarily locked due to repeated failed login attempts.",
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                details={"locked_until": locked_until.isoformat()},
            )

        if user.status != UserStatus.ACTIVE:
            raise AppException(
                code=f"ACCOUNT_{user.status.value}",
                message="Account is not active. Contact an administrator.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if not verify_password(payload.password, user.password_hash):
            user.failed_login_attempts += 1
            if user.failed_login_attempts >= settings.max_failed_login_attempts:
                user.locked_until = now + timedelta(minutes=settings.account_lockout_minutes)
            db.commit()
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

        device_uuid = _parse_optional_uuid(payload.device_id or header_device_id)

        if user.mfa_enabled:
            db.commit()
            mfa_token, expires_in = create_mfa_pending_token(user_id=user.id, device_id=device_uuid)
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
            device_id=device_uuid,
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

    @staticmethod
    def logout(db: Session, session: UserSession) -> None:
        if session.revoked_at is None:
            session.revoked_at = utc_now()
            db.commit()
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

    @staticmethod
    def reset_password(db: Session, reset_token: str, new_password: str) -> None:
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
        logger.info(
            "password_reset_completed",
            extra={"extra_fields": {"user_id": str(user.id), "revoked_sessions": len(active_sessions)}},
        )
