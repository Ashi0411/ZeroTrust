"""Password hashing (Argon2id), JWT management, token hashing, and rate limiting."""

import base64
import hashlib
import re
import secrets
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta
from threading import Lock
from typing import Any
from uuid import UUID

import jwt
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from cryptography.fernet import Fernet, InvalidToken
from fastapi import status

from app.core.config import get_settings
from app.core.exceptions import AppException

_password_hasher = PasswordHasher(
    time_cost=2,
    memory_cost=65536,
    parallelism=2,
    hash_len=32,
    salt_len=16,
    type=Type.ID,
)

# Precomputed dummy hash for constant-time login mitigation when an email is unknown.
_DUMMY_PASSWORD_HASH = _password_hasher.hash("ZeroTrust#DummyTimingGuard!2026")

_DEV_FALLBACK_JWT_SECRET = "dev-only-ephemeral-zerotrust-jwt-secret-change-in-env-32bytes"

_PASSWORD_SPECIAL_RE = re.compile(r"[^A-Za-z0-9]")


def validate_password_strength(password: str) -> None:
    """Enforce enterprise password policy (min 8 chars, upper, lower, digit, special)."""
    errors: list[str] = []
    if len(password) < 8:
        errors.append("Password must be at least 8 characters long.")
    if len(password) > 128:
        errors.append("Password must be at most 128 characters long.")
    if not any(ch.isupper() for ch in password):
        errors.append("Password must contain at least one uppercase letter.")
    if not any(ch.islower() for ch in password):
        errors.append("Password must contain at least one lowercase letter.")
    if not any(ch.isdigit() for ch in password):
        errors.append("Password must contain at least one digit.")
    if not _PASSWORD_SPECIAL_RE.search(password):
        errors.append("Password must contain at least one special character.")

    if errors:
        raise AppException(
            code="WEAK_PASSWORD",
            message="Password does not meet security requirements.",
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            details={"requirements": errors},
        )


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def dummy_verify_password(password: str) -> None:
    """Run an Argon2id verification against a dummy hash to equalize timing."""
    verify_password(password, _DUMMY_PASSWORD_HASH)


def hash_opaque_token(raw_token: str) -> str:
    """Compute a deterministic SHA-256 hex digest for storing opaque tokens safely."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_refresh_token() -> str:
    """Generate a high-entropy opaque refresh token."""
    return secrets.token_urlsafe(48)


def _get_jwt_secret() -> str:
    settings = get_settings()
    if settings.jwt_secret_key:
        return settings.jwt_secret_key
    if settings.app_env.lower() == "production":
        raise AppException(
            code="SERVER_MISCONFIGURED",
            message="Authentication service is not properly configured.",
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
    return _DEV_FALLBACK_JWT_SECRET


def create_access_token(
    *,
    user_id: UUID,
    roles: list[str],
    session_id: UUID,
    mfa_verified: bool,
    expires_delta: timedelta | None = None,
) -> tuple[str, int]:
    """Create a short-lived signed JWT access token."""
    settings = get_settings()
    now = datetime.now(UTC)
    delta = expires_delta or timedelta(minutes=settings.access_token_expire_minutes)
    exp = now + delta
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "roles": roles,
        "session_id": str(session_id),
        "mfa_verified": mfa_verified,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    token = jwt.encode(payload, _get_jwt_secret(), algorithm=settings.jwt_algorithm)
    return token, int(delta.total_seconds())


def create_mfa_pending_token(*, user_id: UUID, device_id: UUID | None = None) -> tuple[str, int]:
    """Create a short-lived pending MFA login challenge token (5 min) for Prompt 05."""
    settings = get_settings()
    now = datetime.now(UTC)
    delta = timedelta(minutes=5)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "device_id": str(device_id) if device_id else None,
        "type": "mfa_pending",
        "iat": int(now.timestamp()),
        "exp": int((now + delta).timestamp()),
    }
    token = jwt.encode(payload, _get_jwt_secret(), algorithm=settings.jwt_algorithm)
    return token, int(delta.total_seconds())


def create_password_reset_token(*, user_id: UUID, password_hash: str) -> str:
    """Create a time-limited single-use password reset token bound to current password hash."""
    settings = get_settings()
    now = datetime.now(UTC)
    exp = now + timedelta(minutes=settings.password_reset_expire_minutes)
    pwd_fingerprint = hash_opaque_token(password_hash)[:24]
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "pwd_fp": pwd_fingerprint,
        "type": "password_reset",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm=settings.jwt_algorithm)


def create_step_up_token(
    *,
    user_id: UUID,
    session_id: UUID,
    access_request_id: UUID | None = None,
) -> tuple[str, int]:
    """Create a short-lived step-up MFA proof token tied to user, session, and optional request."""
    settings = get_settings()
    now = datetime.now(UTC)
    delta = timedelta(minutes=settings.step_up_token_expire_minutes)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "session_id": str(session_id),
        "access_request_id": str(access_request_id) if access_request_id else None,
        "type": "step_up_mfa",
        "iat": int(now.timestamp()),
        "exp": int((now + delta).timestamp()),
    }
    token = jwt.encode(payload, _get_jwt_secret(), algorithm=settings.jwt_algorithm)
    return token, int(delta.total_seconds())


def _get_fernet() -> Fernet:
    settings = get_settings()
    raw_key = settings.mfa_encryption_key.strip()
    if raw_key:
        try:
            return Fernet(raw_key.encode("utf-8"))
        except Exception:
            derived = base64.urlsafe_b64encode(hashlib.sha256(raw_key.encode("utf-8")).digest())
            return Fernet(derived)
    if settings.app_env.lower() == "production":
        raise AppException(
            code="SERVER_MISCONFIGURED",
            message="MFA encryption key is not configured.",
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
    dev_key = base64.urlsafe_b64encode(hashlib.sha256(_DEV_FALLBACK_JWT_SECRET.encode("utf-8")).digest())
    return Fernet(dev_key)


def encrypt_mfa_secret(plaintext_secret: str) -> str:
    """Encrypt a TOTP base32 secret at rest using Fernet."""
    return _get_fernet().encrypt(plaintext_secret.encode("utf-8")).decode("utf-8")


def decrypt_mfa_secret(encrypted_secret: str) -> str:
    """Decrypt a stored TOTP secret."""
    try:
        return _get_fernet().decrypt(encrypted_secret.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise AppException(
            code="MFA_SECRET_DECRYPTION_FAILED",
            message="Unable to verify MFA configuration.",
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        ) from exc


def generate_recovery_codes(count: int = 8) -> list[str]:
    """Generate human-readable single-use recovery codes (e.g. XXXX-XXXX)."""
    codes: list[str] = []
    for _ in range(count):
        raw = secrets.token_hex(4).upper()
        codes.append(f"{raw[:4]}-{raw[4:]}")
    return codes


def hash_recovery_code(user_id: UUID, code: str) -> str:
    """Hash a recovery code bound to the user ID (normalized uppercase, hyphens ignored)."""
    normalized = code.strip().upper().replace("-", "").replace(" ", "")
    return hashlib.sha256(f"{user_id}:{normalized}".encode()).hexdigest()


def decode_token(token: str, expected_type: str) -> dict[str, Any]:
    """Decode and validate JWT signature, expiration, and expected token type."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            _get_jwt_secret(),
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp", "type"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AppException(
            code="TOKEN_EXPIRED",
            message="Token has expired.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise AppException(
            code="INVALID_TOKEN",
            message="Token is invalid.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc

    if payload.get("type") != expected_type:
        raise AppException(
            code="INVALID_TOKEN_TYPE",
            message="Token type is not valid for this operation.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    return payload


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter for auth endpoints."""

    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                raise AppException(
                    code="RATE_LIMIT_EXCEEDED",
                    message="Too many requests. Please wait before trying again.",
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


auth_rate_limiter = SlidingWindowRateLimiter()
