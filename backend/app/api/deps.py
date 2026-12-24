"""Shared FastAPI dependencies: JWT/session auth and RBAC authorization guards."""

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from uuid import UUID

from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.enums import UserStatus
from app.core.exceptions import AppException
from app.core.security import decode_token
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


@dataclass(frozen=True)
class AuthContext:
    user: User
    session: UserSession
    roles: list[str]
    mfa_verified: bool
    permissions: list[str] = field(default_factory=list)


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


def get_current_user(auth: AuthContext = Depends(get_current_auth_context)) -> User:
    """Return the authenticated active User."""
    return auth.user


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
    "get_current_auth_context",
    "get_current_user",
    "get_db",
    "require_permission",
    "require_role",
]
