"""Pydantic schemas for Protected Resources, Dynamic Access Policies, and PDP/PEP."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import (
    AccessDecision,
    DeviceTrustStatus,
    ResourceSensitivity,
    RiskLevel,
)


class ResourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    department: str
    sensitivity: ResourceSensitivity
    required_permission: str
    min_device_trust: DeviceTrustStatus
    is_active: bool
    created_at: datetime


class PolicyCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=3, max_length=150)
    resource_id: UUID | None = None
    allowed_roles: list[str] = Field(default_factory=list)
    required_permission: str | None = Field(default=None, max_length=120)
    min_device_trust: DeviceTrustStatus = DeviceTrustStatus.TRUSTED
    max_risk_score: int = Field(default=69, ge=0, le=100)
    allowed_hours_start: int | None = Field(default=None, ge=0, le=23)
    allowed_hours_end: int | None = Field(default=None, ge=0, le=23)
    priority: int = Field(default=100, ge=1, le=10000)
    is_enabled: bool = True


class PolicyUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=3, max_length=150)
    resource_id: UUID | None = None
    allowed_roles: list[str] | None = None
    required_permission: str | None = Field(default=None, max_length=120)
    min_device_trust: DeviceTrustStatus | None = None
    max_risk_score: int | None = Field(default=None, ge=0, le=100)
    allowed_hours_start: int | None = Field(default=None, ge=0, le=23)
    allowed_hours_end: int | None = Field(default=None, ge=0, le=23)
    priority: int | None = Field(default=None, ge=1, le=10000)
    is_enabled: bool | None = None


class PolicyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    resource_id: UUID | None = None
    allowed_roles: list[str]
    required_permission: str | None = None
    min_device_trust: DeviceTrustStatus
    max_risk_score: int
    allowed_hours_start: int | None = None
    allowed_hours_end: int | None = None
    priority: int
    is_enabled: bool
    created_at: datetime
    updated_at: datetime


class AccessRequestInput(BaseModel):
    """Strict schema rejecting client-tampered risk_score, trust_status, or decision fields."""

    model_config = ConfigDict(extra="forbid")

    resource_id: UUID
    device_id: str | None = Field(default=None, max_length=64)
    step_up_token: str | None = Field(default=None, max_length=1024)


class AccessDecisionResponse(BaseModel):
    access_request_id: UUID
    resource_id: UUID
    resource_code: str
    resource_name: str
    decision: AccessDecision
    risk_score: int | None = None
    risk_level: RiskLevel | None = None
    device_trust_status: DeviceTrustStatus | None = None
    step_up_verified: bool = False
    reasons: list[str] = Field(default_factory=list)
    evaluated_policy_ids: list[str] = Field(default_factory=list)
    created_at: datetime


class AccessRequestHistoryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    user_email: str | None = None
    user_name: str | None = None
    session_id: UUID | None = None
    device_id: UUID | None = None
    device_name: str | None = None
    resource_id: UUID
    resource_name: str | None = None
    resource_code: str | None = None
    decision: AccessDecision
    risk_score: int | None = None
    risk_level: RiskLevel | None = None
    reasons: list[str]
    evaluated_policy_ids: list[Any]
    step_up_verified: bool
    created_at: datetime


class ProtectedResourceAccessResponse(BaseModel):
    resource: ResourceOut
    decision: AccessDecisionResponse
    portal_data: dict[str, Any]
