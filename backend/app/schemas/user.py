"""Pydantic request/response schemas for Admin User Management and User Profile APIs."""

import re
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.enums import UserStatus

_UPPER_RE = re.compile(r"[A-Z]")
_LOWER_RE = re.compile(r"[a-z]")
_DIGIT_RE = re.compile(r"\d")
_SPECIAL_RE = re.compile(r"[^A-Za-z0-9]")


def _validate_password_policy(value: str) -> str:
    if len(value) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if len(value) > 128:
        raise ValueError("Password must not exceed 128 characters.")
    if not _UPPER_RE.search(value):
        raise ValueError("Password must include at least one uppercase letter.")
    if not _LOWER_RE.search(value):
        raise ValueError("Password must include at least one lowercase letter.")
    if not _DIGIT_RE.search(value):
        raise ValueError("Password must include at least one digit.")
    if not _SPECIAL_RE.search(value):
        raise ValueError("Password must include at least one special character.")
    return value


def _clean_required_name(value: str) -> str:
    cleaned = value.strip()
    if len(cleaned) < 2:
        raise ValueError("Full name must be at least 2 characters.")
    if len(cleaned) > 150:
        raise ValueError("Full name must not exceed 150 characters.")
    return cleaned


def _clean_optional_department(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > 100:
        raise ValueError("Department must not exceed 100 characters.")
    return cleaned


class UserSortField(StrEnum):
    CREATED_AT = "created_at"
    UPDATED_AT = "updated_at"
    FULL_NAME = "full_name"
    EMAIL = "email"
    DEPARTMENT = "department"
    STATUS = "status"
    LAST_LOGIN_AT = "last_login_at"


class SortOrder(StrEnum):
    ASC = "asc"
    DESC = "desc"


class RoleSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None = None
    is_system: bool = False


class UserResponse(BaseModel):
    """Safe user representation — strictly excludes `password_hash`."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    full_name: str
    department: str | None = None
    status: UserStatus
    mfa_enabled: bool
    failed_login_attempts: int
    locked_until: datetime | None = None
    last_login_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    roles: list[RoleSummary] = Field(default_factory=list)


class UserProfileResponse(BaseModel):
    """Authenticated user's own profile including assigned roles and effective permissions."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    full_name: str
    department: str | None = None
    status: UserStatus
    mfa_enabled: bool
    last_login_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    roles: list[RoleSummary] = Field(default_factory=list)
    permissions: list[str] = Field(default_factory=list)


class UserCreateRequest(BaseModel):
    """Admin-only user creation payload (never used for employee self-registration)."""

    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str
    full_name: str
    department: str | None = None
    status: UserStatus = UserStatus.ACTIVE
    role_ids: list[UUID] = Field(default_factory=list)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return _validate_password_policy(value)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str) -> str:
        return _clean_required_name(value)

    @field_validator("department")
    @classmethod
    def check_department(cls, value: str | None) -> str | None:
        return _clean_optional_department(value)


class UserUpdateRequest(BaseModel):
    """Admin-only partial user update payload."""

    model_config = ConfigDict(extra="forbid")

    full_name: str | None = None
    department: str | None = None
    status: UserStatus | None = None
    password: str | None = None

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _clean_required_name(value)

    @field_validator("department")
    @classmethod
    def check_department(cls, value: str | None) -> str | None:
        return _clean_optional_department(value)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_password_policy(value)


class UserProfileUpdateRequest(BaseModel):
    """Self-service profile update — restricted strictly to safe identity attributes."""

    model_config = ConfigDict(extra="forbid")

    full_name: str | None = None
    department: str | None = None

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _clean_required_name(value)

    @field_validator("department")
    @classmethod
    def check_department(cls, value: str | None) -> str | None:
        return _clean_optional_department(value)


class AssignRoleRequest(BaseModel):
    """Payload to assign an existing IAM role to a user."""

    model_config = ConfigDict(extra="forbid")

    role_id: UUID
