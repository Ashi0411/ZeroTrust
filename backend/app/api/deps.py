"""Shared FastAPI dependencies for database sessions and authenticated RBAC context.

NOTE: Authentication endpoints (login, self-registration, token issuance, MFA) and
IAM role/permission definitions live in Minal's `feature/auth-iam` routers. This module
provides read-only Bearer JWT verification and role checks against the shared
`users`, `roles`, `user_roles`, `role_permissions`, `permissions`, and `sessions` tables
so User Management and downstream routers enforce authorization fail-closed until
Checkpoint 4 integration.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

import jwt
from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.enums import UserStatus
from app.core.exceptions import AppException
from app.database.base import utc_now
from app.database.session import get_db
from app.models.auth import UserSession
from app.models.iam import Permission, Role, RolePermission, UserRole
from app.models.user import User

_bearer_scheme = HTTPBearer(auto_error=False)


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


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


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


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> CurrentUser:
    """Validate Bearer JWT, enforce active user/session state, and load IAM roles."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise AppException(
            code="AUTH_REQUIRED",
            message="Authentication credentials were not provided.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    settings = get_settings()
    if not settings.jwt_secret_key:
        raise AppException(
            code="AUTH_UNAVAILABLE",
            message="Authentication service is not configured.",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret_key,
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
    raw_sid = payload.get("sid")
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
            code="INVALID_TOKEN",
            message="Authenticated user no longer exists.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if user.status != UserStatus.ACTIVE:
        raise AppException(
            code="ACCOUNT_INACTIVE",
            message="User account is not active.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    if user.locked_until is not None and _as_utc(user.locked_until) > utc_now():
        raise AppException(
            code="ACCOUNT_LOCKED",
            message="User account is temporarily locked.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    role_rows = db.execute(
        select(Role.id, Role.name)
        .join(UserRole, UserRole.role_id == Role.id)
        .where(UserRole.user_id == user.id)
        .order_by(Role.name.asc())
    ).all()
    role_ids = [row.id for row in role_rows]
    role_names = tuple(row.name for row in role_rows)

    permission_codes: tuple[str, ...] = ()
    if role_ids:
        perm_rows = db.scalars(
            select(Permission.code)
            .join(RolePermission, RolePermission.permission_id == Permission.id)
            .where(RolePermission.role_id.in_(role_ids))
            .distinct()
            .order_by(Permission.code.asc())
        ).all()
        permission_codes = tuple(perm_rows)

    return CurrentUser(
        user=user,
        roles=role_names,
        permissions=permission_codes,
        session_id=session_id,
    )


def require_roles(*allowed_roles: str) -> Callable[..., CurrentUser]:
    """Require the authenticated user to hold at least one of `allowed_roles`."""

    def _dependency(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not current_user.has_any_role(*allowed_roles):
            raise AppException(
                code="FORBIDDEN",
                message="You do not have permission to perform this action.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        return current_user

    return _dependency


__all__ = ["CurrentUser", "get_current_user", "get_db", "require_roles"]
