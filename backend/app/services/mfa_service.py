"""Multi-Factor Authentication (TOTP MFA & Step-Up MFA) service."""

import logging
from datetime import UTC, datetime, timedelta
from uuid import UUID

import pyotp
from fastapi import status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.enums import UserStatus
from app.core.exceptions import AppException
from app.core.security import (
    auth_rate_limiter,
    create_access_token,
    create_step_up_token,
    decode_token,
    decrypt_mfa_secret,
    encrypt_mfa_secret,
    generate_recovery_codes,
    generate_refresh_token,
    hash_opaque_token,
    hash_recovery_code,
    verify_password,
)
from app.database.base import utc_now
from app.models.auth import UserSession
from app.models.mfa import MFAMethod, RecoveryCode
from app.models.user import User
from app.schemas.auth import LoginResponse
from app.schemas.mfa import (
    MFADisableRequest,
    MFASetupResponse,
    MFAStatusResponse,
    MFAVerifyLoginRequest,
    MFAVerifySetupResponse,
    StepUpMFARequest,
    StepUpMFAResponse,
)
from app.services.auth_service import AuthService

logger = logging.getLogger("zerotrust.mfa")

MFA_ISSUER = "ZeroTrust (ABC Technologies)"
OTP_RATE_LIMIT_ATTEMPTS = 5
OTP_RATE_LIMIT_WINDOW_SECONDS = 60


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _check_otp_rate_limit(scope: str, subject: str) -> None:
    auth_rate_limiter.check(
        f"mfa:{scope}:{subject}",
        max_requests=OTP_RATE_LIMIT_ATTEMPTS,
        window_seconds=OTP_RATE_LIMIT_WINDOW_SECONDS,
    )


def _verify_totp_with_replay_guard(method: MFAMethod, otp_code: str, *, now: datetime) -> None:
    cleaned = otp_code.strip().replace(" ", "")
    if not cleaned.isdigit() or len(cleaned) != 6:
        raise AppException(
            code="INVALID_OTP",
            message="Invalid one-time verification code.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    secret = decrypt_mfa_secret(method.secret_encrypted)
    totp = pyotp.TOTP(secret)

    # Replay guard: reject if an OTP was already accepted in the exact same 30-second step.
    last_used = _as_utc(method.last_used_at)
    current_slot = int(now.timestamp()) // totp.interval
    if last_used is not None and (int(last_used.timestamp()) // totp.interval) == current_slot:
        if totp.verify(cleaned, for_time=now, valid_window=0):
            raise AppException(
                code="OTP_ALREADY_USED",
                message="This one-time code has already been used. Wait for the next code.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

    if not totp.verify(cleaned, for_time=now, valid_window=1):
        raise AppException(
            code="INVALID_OTP",
            message="Invalid one-time verification code.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )


def _consume_recovery_code(db: Session, user_id: UUID, raw_code: str, *, now: datetime) -> None:
    code_hash = hash_recovery_code(user_id, raw_code)
    record = db.scalar(
        select(RecoveryCode).where(
            RecoveryCode.user_id == user_id,
            RecoveryCode.code_hash == code_hash,
            RecoveryCode.used_at.is_(None),
        )
    )
    if record is None:
        raise AppException(
            code="INVALID_RECOVERY_CODE",
            message="Recovery code is invalid or has already been used.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    record.used_at = now


class MFAService:
    """TOTP MFA, recovery codes, and Step-Up MFA workflows."""

    @staticmethod
    def _get_totp_method(db: Session, user_id: UUID) -> MFAMethod | None:
        return db.scalar(
            select(MFAMethod).where(
                MFAMethod.user_id == user_id,
                MFAMethod.method_type == "TOTP",
            )
        )

    @classmethod
    def setup_mfa(cls, db: Session, user: User) -> MFASetupResponse:
        existing = cls._get_totp_method(db, user.id)
        if user.mfa_enabled and existing is not None and existing.is_enabled:
            raise AppException(
                code="MFA_ALREADY_ENABLED",
                message="MFA is already enabled for this account.",
                status_code=status.HTTP_409_CONFLICT,
            )

        secret = pyotp.random_base32()
        encrypted_secret = encrypt_mfa_secret(secret)

        if existing is not None:
            existing.secret_encrypted = encrypted_secret
            existing.is_enabled = False
            existing.verified_at = None
            existing.last_used_at = None
        else:
            db.add(
                MFAMethod(
                    user_id=user.id,
                    method_type="TOTP",
                    secret_encrypted=encrypted_secret,
                    is_enabled=False,
                )
            )
        db.commit()

        provisioning_uri = pyotp.TOTP(secret).provisioning_uri(
            name=user.email,
            issuer_name=MFA_ISSUER,
        )
        logger.info("mfa_setup_initiated", extra={"extra_fields": {"user_id": str(user.id)}})

        return MFASetupResponse(
            method_type="TOTP",
            provisioning_uri=provisioning_uri,
            issuer=MFA_ISSUER,
            account_name=user.email,
            message="Scan the QR code in your authenticator app and verify with a 6-digit code.",
        )

    @classmethod
    def verify_setup(cls, db: Session, user: User, otp_code: str) -> MFAVerifySetupResponse:
        _check_otp_rate_limit("verify_setup", str(user.id))
        method = cls._get_totp_method(db, user.id)
        if method is None:
            raise AppException(
                code="MFA_NOT_INITIALIZED",
                message="MFA setup has not been initiated.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if method.is_enabled and user.mfa_enabled:
            raise AppException(
                code="MFA_ALREADY_ENABLED",
                message="MFA is already enabled for this account.",
                status_code=status.HTTP_409_CONFLICT,
            )

        now = utc_now()
        _verify_totp_with_replay_guard(method, otp_code, now=now)

        method.is_enabled = True
        method.verified_at = now
        method.last_used_at = now
        user.mfa_enabled = True

        # Replace any previous recovery codes with fresh single-use hashed codes.
        db.execute(delete(RecoveryCode).where(RecoveryCode.user_id == user.id))
        plaintext_codes = generate_recovery_codes(count=8)
        for code in plaintext_codes:
            db.add(
                RecoveryCode(
                    user_id=user.id,
                    code_hash=hash_recovery_code(user.id, code),
                )
            )

        db.commit()
        logger.info("mfa_enabled", extra={"extra_fields": {"user_id": str(user.id)}})

        return MFAVerifySetupResponse(
            mfa_enabled=True,
            recovery_codes=plaintext_codes,
            message=(
                "MFA enabled successfully. Store these recovery codes securely; "
                "they will not be shown again."
            ),
        )

    @classmethod
    def verify_login(
        cls,
        db: Session,
        payload: MFAVerifyLoginRequest,
        *,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> LoginResponse:
        token_payload = decode_token(payload.mfa_token, expected_type="mfa_pending")
        try:
            user_id = UUID(token_payload["sub"])
        except (KeyError, ValueError) as exc:
            raise AppException(
                code="INVALID_MFA_TOKEN",
                message="MFA challenge token is invalid.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        _check_otp_rate_limit("verify_login", str(user_id))

        user = db.get(User, user_id)
        if user is None or user.status != UserStatus.ACTIVE:
            raise AppException(
                code="ACCOUNT_INACTIVE",
                message="Account is not active.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        method = cls._get_totp_method(db, user.id)
        if not user.mfa_enabled or method is None or not method.is_enabled:
            raise AppException(
                code="MFA_NOT_ENABLED",
                message="MFA is not enabled for this account.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        now = utc_now()
        if payload.otp_code:
            _verify_totp_with_replay_guard(method, payload.otp_code, now=now)
            method.last_used_at = now
        elif payload.recovery_code:
            _consume_recovery_code(db, user.id, payload.recovery_code, now=now)
        else:
            raise AppException(
                code="MFA_CODE_REQUIRED",
                message="Provide either an otp_code or a recovery_code.",
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            )

        settings = get_settings()
        raw_device = token_payload.get("device_id")
        device_uuid = UUID(raw_device) if raw_device else None

        user.last_login_at = now
        raw_refresh_token = generate_refresh_token()
        session = UserSession(
            user_id=user.id,
            device_id=device_uuid,
            refresh_token_hash=hash_opaque_token(raw_refresh_token),
            mfa_verified=True,
            ip_address=ip_address,
            user_agent=user_agent[:512] if user_agent else None,
            expires_at=now + timedelta(days=settings.refresh_token_expire_days),
        )
        db.add(session)
        db.commit()
        db.refresh(session)
        db.refresh(user)

        roles = AuthService.get_user_roles(db, user.id)
        access_token, expires_in = create_access_token(
            user_id=user.id,
            roles=roles,
            session_id=session.id,
            mfa_verified=True,
        )

        logger.info(
            "mfa_login_verified",
            extra={"extra_fields": {"user_id": str(user.id), "session_id": str(session.id)}},
        )

        return LoginResponse(
            mfa_required=False,
            token_type="bearer",
            access_token=access_token,
            refresh_token=raw_refresh_token,
            expires_in=expires_in,
            user=AuthService.to_user_summary(db, user, roles=roles),
        )

    @classmethod
    def verify_step_up(
        cls,
        db: Session,
        *,
        user: User,
        session: UserSession,
        payload: StepUpMFARequest,
    ) -> StepUpMFAResponse:
        _check_otp_rate_limit("step_up", str(user.id))

        method = cls._get_totp_method(db, user.id)
        if not user.mfa_enabled or method is None or not method.is_enabled:
            raise AppException(
                code="MFA_NOT_ENABLED",
                message="Step-up MFA requires TOTP MFA to be enabled on your account.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        now = utc_now()
        _verify_totp_with_replay_guard(method, payload.otp_code, now=now)
        method.last_used_at = now
        session.mfa_verified = True
        db.commit()

        step_up_token, expires_in = create_step_up_token(
            user_id=user.id,
            session_id=session.id,
            access_request_id=payload.access_request_id,
        )

        logger.info(
            "mfa_step_up_verified",
            extra={
                "extra_fields": {
                    "user_id": str(user.id),
                    "session_id": str(session.id),
                    "access_request_id": str(payload.access_request_id)
                    if payload.access_request_id
                    else None,
                }
            },
        )

        return StepUpMFAResponse(
            step_up_token=step_up_token,
            token_type="step_up_mfa",
            expires_in=expires_in,
            access_request_id=payload.access_request_id,
            message="Step-up MFA verified. Re-submit your access request with step_up_token.",
        )

    @classmethod
    def disable_mfa(cls, db: Session, user: User, payload: MFADisableRequest) -> None:
        _check_otp_rate_limit("disable", str(user.id))

        if not verify_password(payload.password, user.password_hash):
            raise AppException(
                code="INVALID_CREDENTIALS",
                message="Password verification failed.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        method = cls._get_totp_method(db, user.id)
        if not user.mfa_enabled or method is None or not method.is_enabled:
            raise AppException(
                code="MFA_NOT_ENABLED",
                message="MFA is not currently enabled.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        now = utc_now()
        if payload.otp_code:
            _verify_totp_with_replay_guard(method, payload.otp_code, now=now)
        elif payload.recovery_code:
            _consume_recovery_code(db, user.id, payload.recovery_code, now=now)
        else:
            raise AppException(
                code="MFA_CODE_REQUIRED",
                message="Provide either an otp_code or a recovery_code to disable MFA.",
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            )

        user.mfa_enabled = False
        db.execute(delete(MFAMethod).where(MFAMethod.user_id == user.id))
        db.execute(delete(RecoveryCode).where(RecoveryCode.user_id == user.id))
        db.commit()

        logger.info("mfa_disabled", extra={"extra_fields": {"user_id": str(user.id)}})

    @classmethod
    def get_status(cls, db: Session, user: User) -> MFAStatusResponse:
        method = cls._get_totp_method(db, user.id)
        remaining = db.scalar(
            select(func.count(RecoveryCode.id)).where(
                RecoveryCode.user_id == user.id,
                RecoveryCode.used_at.is_(None),
            )
        )
        return MFAStatusResponse(
            mfa_enabled=bool(user.mfa_enabled and method is not None and method.is_enabled),
            method_type=method.method_type if (method and method.is_enabled) else None,
            verified_at=method.verified_at if (method and method.is_enabled) else None,
            last_used_at=method.last_used_at if (method and method.is_enabled) else None,
            remaining_recovery_codes=int(remaining or 0),
        )
