"""IAM (RBAC) API endpoints: roles, permissions, and role-permission mappings.

Note: User-role assignment (`/api/users/{id}/roles`) is owned by Ashinshana's
User Management module and is intentionally not duplicated here.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_db, require_permission
from app.schemas.auth import MessageResponse
from app.schemas.iam import (
    PermissionCreateRequest,
    PermissionOut,
    RoleCreateRequest,
    RoleOut,
    RolePermissionAssignRequest,
    RoleUpdateRequest,
)
from app.services.iam_service import IAMService

router = APIRouter(prefix="/iam", tags=["IAM"])


@router.get("/roles", response_model=list[RoleOut])
def list_roles(
    _auth: AuthContext = Depends(require_permission("iam:read")),
    db: Session = Depends(get_db),
) -> list[RoleOut]:
    return IAMService.list_roles(db)


@router.post("/roles", response_model=RoleOut, status_code=status.HTTP_201_CREATED)
def create_role(
    payload: RoleCreateRequest,
    _auth: AuthContext = Depends(require_permission("iam:manage")),
    db: Session = Depends(get_db),
) -> RoleOut:
    return IAMService.create_role(db, payload)


@router.patch("/roles/{role_id}", response_model=RoleOut)
def update_role(
    role_id: UUID,
    payload: RoleUpdateRequest,
    auth: AuthContext = Depends(require_permission("iam:manage")),
    db: Session = Depends(get_db),
) -> RoleOut:
    return IAMService.update_role(db, role_id, payload, actor_roles=auth.roles)


@router.delete("/roles/{role_id}", response_model=MessageResponse)
def delete_role(
    role_id: UUID,
    auth: AuthContext = Depends(require_permission("iam:manage")),
    db: Session = Depends(get_db),
) -> MessageResponse:
    IAMService.delete_role(db, role_id, actor_roles=auth.roles)
    return MessageResponse(message="Role deleted successfully.")


@router.get("/permissions", response_model=list[PermissionOut])
def list_permissions(
    _auth: AuthContext = Depends(require_permission("iam:read")),
    db: Session = Depends(get_db),
) -> list[PermissionOut]:
    return IAMService.list_permissions(db)


@router.post("/permissions", response_model=PermissionOut, status_code=status.HTTP_201_CREATED)
def create_permission(
    payload: PermissionCreateRequest,
    _auth: AuthContext = Depends(require_permission("iam:manage")),
    db: Session = Depends(get_db),
) -> PermissionOut:
    return IAMService.create_permission(db, payload)


@router.post("/roles/{role_id}/permissions", response_model=RoleOut)
def assign_role_permissions(
    role_id: UUID,
    payload: RolePermissionAssignRequest,
    auth: AuthContext = Depends(require_permission("iam:manage")),
    db: Session = Depends(get_db),
) -> RoleOut:
    return IAMService.assign_permissions_to_role(
        db,
        role_id,
        payload.permission_ids,
        actor_roles=auth.roles,
        actor_permissions=auth.permissions,
    )


@router.delete("/roles/{role_id}/permissions/{permission_id}", response_model=RoleOut)
def remove_role_permission(
    role_id: UUID,
    permission_id: UUID,
    auth: AuthContext = Depends(require_permission("iam:manage")),
    db: Session = Depends(get_db),
) -> RoleOut:
    return IAMService.remove_permission_from_role(
        db,
        role_id,
        permission_id,
        actor_roles=auth.roles,
    )
