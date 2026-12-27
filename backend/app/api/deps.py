"""Shared FastAPI dependencies: unified JWT/session authentication and RBAC guards.

Supports both:
- `AuthContext` / `get_current_auth_context` / `require_role` / `require_permission`
  (used by Auth, MFA, IAM, Policies, Resources, and PDP/PEP modules)
- `CurrentUser` / `get_current_user` / `require_roles`
  (used by User Management, Device Trust, Risk, UBA, Security Monitoring, and Dashboard modules)
"""

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from uuid import UUID

import jwt
from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.enums import UserStatus
from app.core.exceptions import AppException
from app.core.security import _get_jwt_secret, decode_token
from app.database.base import utc_now
from app.database.session import get_db
from app.models.auth import UserSession
from app.models.user import User
from app.services.auth_service import AuthService
from app.services.iam_service import IAMService

bearer_scheme = HTTPBearer(auto_error=False)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _parse_uuid_claim(raw: object, *, error_message: str) -> UUID:
    if not isinstance(raw, str):
        raise AppException(
            code="INVALID_TOKEN",
            message=error_message,
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    try:
        return UUID(raw)
    except ValueError as exc:
        raise AppException(
            code="INVALID_TOKEN",
            message=error_message,
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc


@dataclass(frozen=True)
class AuthContext:
    """Verified authentication & RBAC context requiring an active DB session."""

    user: User
    session: UserSession
    roles: list[str]
    mfa_verified: bool
    permissions: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class CurrentUser:
    """Verified authenticated user context loaded from the database."""

    user: User
    roles: tuple[str, ...]
    permissions: tuple[str, ...]
    session_id: UUID | None = None

    def has_any_role(self, *role_names: str) -> bool:
        normalized = {name.lower() for name in role_names}
        return any(role.lower() in normalized for role in self.roles)


def get_current_auth_context(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthContext:
    """Validate Bearer JWT, active non-revoked session, and ACTIVE user status."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppException(
            code="AUTHENTICATION_REQUIRED",
            message="Valid Bearer authentication token is required.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    payload = decode_token(credentials.credentials, expected_type="access")
    try:
        user_id = UUID(payload["sub"])
        session_id = UUID(payload["session_id"])
    except (KeyError, ValueError) as exc:
        raise AppException(
            code="INVALID_TOKEN",
            message="Token payload is malformed.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc

    session = db.get(UserSession, session_id)
    if session is None or session.user_id != user_id or session.revoked_at is not None:
        raise AppException(
            code="SESSION_REVOKED",
            message="Session is no longer active.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if _as_utc(session.expires_at) <= utc_now():
        raise AppException(
            code="SESSION_EXPIRED",
            message="Session has expired.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    user = db.get(User, user_id)
    if user is None:
        raise AppException(
            code="USER_NOT_FOUND",
            message="Authenticated user does not exist.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if user.status != UserStatus.ACTIVE:
        raise AppException(
            code=f"ACCOUNT_{user.status.value}",
            message="Account is not active.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    roles = AuthService.get_user_roles(db, user.id)
    permissions = IAMService.get_user_permissions(db, user.id)
    return AuthContext(
        user=user,
        session=session,
        roles=roles,
        mfa_verified=bool(session.mfa_verified),
        permissions=permissions,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> CurrentUser:
    """Validate Bearer JWT (supporting both `session_id` and `sid`), user status, and IAM roles."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise AppException(
            code="AUTH_REQUIRED",
            message="Authentication credentials were not provided.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    settings = get_settings()
    try:
        secret = _get_jwt_secret()
    except AppException as exc:
        raise AppException(
            code="AUTH_UNAVAILABLE",
            message="Authentication service is not configured.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        ) from exc

    try:
        payload = jwt.decode(
            credentials.credentials,
            secret,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AppException(
            code="TOKEN_EXPIRED",
            message="Access token has expired.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise AppException(
            code="INVALID_TOKEN",
            message="Invalid authentication token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        ) from exc

    token_type = payload.get("type")
    if token_type is not None and token_type != "access":
        raise AppException(
            code="INVALID_TOKEN_TYPE",
            message="Access token required.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    user_id = _parse_uuid_claim(payload.get("sub"), error_message="Invalid token subject.")

    session_id: UUID | None = None
    raw_sid = payload.get("session_id") or payload.get("sid")
    if raw_sid is not None:
        session_id = _parse_uuid_claim(raw_sid, error_message="Invalid session identifier.")
        session_row = db.get(UserSession, session_id)
        if (
            session_row is None
            or session_row.user_id != user_id
            or session_row.revoked_at is not None
            or _as_utc(session_row.expires_at) <= utc_now()
        ):
            raise AppException(
                code="SESSION_REVOKED",
                message="Session is expired or has been revoked.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

    user = db.get(User, user_id)
    if user is None:
        raise AppException(
            code="USER_NOT_FOUND",
            message="Authenticated user no longer exists.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if user.status != UserStatus.ACTIVE:
        raise AppException(
            code=f"ACCOUNT_{user.status.value}",
            message="User account is not active.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if user.locked_until is not None and _as_utc(user.locked_until) > utc_now():
        raise AppException(
            code="ACCOUNT_LOCKED",
            message="User account is temporarily locked.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    roles = tuple(AuthService.get_user_roles(db, user.id))
    permissions = tuple(IAMService.get_user_permissions(db, user.id))
    return CurrentUser(
        user=user,
        roles=roles,
        permissions=permissions,
        session_id=session_id,
    )


def require_role(*allowed_roles: str) -> Callable[[AuthContext], AuthContext]:
    """Dependency factory enforcing that the authenticated user holds at least one allowed role."""
    allowed_set = set(allowed_roles)

    def _dependency(auth: AuthContext = Depends(get_current_auth_context)) -> AuthContext:
        if not (set(auth.roles) & allowed_set):
            raise AppException(
                code="FORBIDDEN",
                message="You do not have the required role to perform this action.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return auth

    return _dependency


def require_roles(*allowed_roles: str) -> Callable[..., CurrentUser]:
    """Require the authenticated `CurrentUser` to hold at least one of `allowed_roles`."""

    def _dependency(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not current_user.has_any_role(*allowed_roles):
            raise AppException(
                code="FORBIDDEN",
                message="You do not have permission to perform this action.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return current_user

    return _dependency


def require_permission(*required_permissions: str) -> Callable[[AuthContext], AuthContext]:
    """Dependency factory enforcing that the authenticated user holds all required permissions."""
    required_set = set(required_permissions)

    def _dependency(auth: AuthContext = Depends(get_current_auth_context)) -> AuthContext:
        if "Admin" in auth.roles:
            return auth
        if not required_set.issubset(set(auth.permissions)):
            raise AppException(
                code="FORBIDDEN",
                message="You do not have the required permission to perform this action.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return auth

    return _dependency


__all__ = [
    "AuthContext",
    "CurrentUser",
    "get_current_auth_context",
    "get_current_user",
    "get_db",
    "require_permission",
    "require_role",
    "require_roles",
]
