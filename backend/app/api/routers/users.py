"""Admin User Management & User Profile router (`/api/users`).

Owned by `feature/risk-device` per `docs/architecture/INTEGRATION_CONTRACT.md`.
Employee self-registration (`/api/auth/register`) and IAM role/permission
definitions (`/api/iam`) remain strictly in Minal's `feature/auth-iam` modules.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user, get_db, require_roles
from app.core.enums import UserStatus
from app.core.exceptions import AppException
from app.schemas.common import PaginatedResponse
from app.schemas.user import (
    AssignRoleRequest,
    SortOrder,
    UserCreateRequest,
    UserProfileResponse,
    UserProfileUpdateRequest,
    UserResponse,
    UserSortField,
    UserUpdateRequest,
)
from app.services.user_service import user_service

router = APIRouter(prefix="/users", tags=["User Management"])

_READ_ROLES = ("Admin", "Manager", "Security Analyst")
_ADMIN_ROLES = ("Admin",)


# ---------------------------------------------------------------------------
# Authenticated User Profile (`/api/users/me/profile`)
# Defined BEFORE `/{user_id}` so literal `"me"` is never matched as a UUID.
# ---------------------------------------------------------------------------


@router.get("/me/profile", response_model=UserProfileResponse)
def get_my_profile(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserProfileResponse:
    """Return the authenticated user's own profile, roles, and permissions."""
    return user_service.get_own_profile(db, current_user)


@router.patch("/me/profile", response_model=UserProfileResponse)
def update_my_profile(
    payload: UserProfileUpdateRequest,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserProfileResponse:
    """Update safe profile attributes (`full_name`, `department`) for the signed-in user."""
    return user_service.update_own_profile(db, current_user, payload)


# ---------------------------------------------------------------------------
# Admin / Manager User Directory & CRUD (`/api/users`)
# ---------------------------------------------------------------------------


@router.get("", response_model=PaginatedResponse[UserResponse])
def list_users(
    search: str | None = Query(default=None, max_length=150, description="Search email or full name"),
    role: str | None = Query(default=None, max_length=80, description="Filter by IAM role name or UUID"),
    department: str | None = Query(default=None, max_length=100, description="Filter by department"),
    user_status: UserStatus | None = Query(default=None, alias="status", description="Filter by status"),
    sort_by: UserSortField = Query(default=UserSortField.CREATED_AT),
    sort_order: SortOrder = Query(default=SortOrder.DESC),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: CurrentUser = Depends(require_roles(*_READ_ROLES)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[UserResponse]:
    """List users with search, role/department/status filtering, sorting, and pagination."""
    return user_service.list_users(
        db,
        search=search,
        role=role,
        department=department,
        user_status=user_status,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreateRequest,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Admin-create a new user account and optionally assign existing IAM roles."""
    return user_service.create_user(db, payload, actor_id=current_user.user.id)


@router.get("/{user_id}", response_model=UserResponse)
def get_user_by_id(
    user_id: UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Retrieve a user by ID (allowed for Admin, Manager, Security Analyst, or the user themselves)."""
    if current_user.user.id != user_id and not current_user.has_any_role(*_READ_ROLES):
        raise AppException(
            code="FORBIDDEN",
            message="You do not have permission to view this user.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return user_service.get_user(db, user_id)


@router.patch("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: UUID,
    payload: UserUpdateRequest,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Admin partial update of user attributes, account status, or password."""
    return user_service.update_user(db, user_id, payload, actor_id=current_user.user.id)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> Response:
    """Admin delete a user account (self-deletion and last-Admin deletion are blocked)."""
    user_service.delete_user(db, user_id, actor_id=current_user.user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Account Status Management (`/api/users/{user_id}/activate|deactivate`)
# ---------------------------------------------------------------------------


@router.post("/{user_id}/activate", response_model=UserResponse)
def activate_user(
    user_id: UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Activate a user account and clear brute-force lockout counters."""
    return user_service.activate_user(db, user_id, actor_id=current_user.user.id)


@router.post("/{user_id}/deactivate", response_model=UserResponse)
def deactivate_user(
    user_id: UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Deactivate a user account (`INACTIVE`) and revoke all active sessions."""
    return user_service.deactivate_user(db, user_id, actor_id=current_user.user.id)


# ---------------------------------------------------------------------------
# IAM Role Assignment (`/api/users/{user_id}/roles`)
# ---------------------------------------------------------------------------


@router.post(
    "/{user_id}/roles",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def assign_role_to_user(
    user_id: UUID,
    payload: AssignRoleRequest,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Assign an existing IAM role to a user."""
    return user_service.assign_role(
        db,
        user_id=user_id,
        role_id=payload.role_id,
        actor_id=current_user.user.id,
    )


@router.delete("/{user_id}/roles/{role_id}", response_model=UserResponse)
def remove_role_from_user(
    user_id: UUID,
    role_id: UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Remove an assigned IAM role from a user."""
    return user_service.remove_role(
        db,
        user_id=user_id,
        role_id=role_id,
        actor_id=current_user.user.id,
    )
