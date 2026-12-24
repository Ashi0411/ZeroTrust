"""Pydantic schemas for IAM (RBAC) roles, permissions, and mappings."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PermissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    resource_type: str
    action: str
    description: str | None = None
    created_at: datetime


class PermissionCreateRequest(BaseModel):
    code: str = Field(min_length=3, max_length=120, pattern=r"^[a-z0-9_:-]+$")
    resource_type: str = Field(min_length=2, max_length=80)
    action: str = Field(min_length=2, max_length=60)
    description: str | None = Field(default=None, max_length=255)


class RoleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None = None
    is_system: bool
    permissions: list[PermissionOut] = Field(default_factory=list)
    created_at: datetime


class RoleCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=255)


class RoleUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=255)


class RolePermissionAssignRequest(BaseModel):
    permission_ids: list[UUID] = Field(min_length=1)
