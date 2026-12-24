"""Pydantic schemas for Device Trust Management (`/api/devices`).

Security note: Request schemas use `extra="forbid"` so tampered client payloads
attempting to inject `trust_status`, `trust_score`, or `posture_snapshot` are
strictly rejected with 422 VALIDATION_ERROR.
"""

from datetime import datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.enums import DeviceTrustStatus


class DeviceSortField(StrEnum):
    LAST_SEEN_AT = "last_seen_at"
    CREATED_AT = "created_at"
    TRUST_SCORE = "trust_score"
    NAME = "name"


class DeviceOwnerSummary(BaseModel):
    id: UUID
    email: str
    full_name: str
    department: str | None = None


class DeviceVerificationHistoryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    previous_status: DeviceTrustStatus | None = None
    new_status: DeviceTrustStatus
    changed_by: UUID | None = None
    reason: str | None = None
    created_at: datetime


class DeviceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    client_device_uuid: str
    name: str
    device_type: str
    os_family: str
    os_version: str | None = None
    browser: str | None = None
    ip_address: str | None = None
    network_zone: str | None = None
    trust_status: DeviceTrustStatus
    trust_score: int
    posture_snapshot: dict[str, Any]
    is_simulated_posture: bool = True
    last_seen_at: datetime
    created_at: datetime
    owner: DeviceOwnerSummary | None = None


class DeviceDetailResponse(DeviceResponse):
    verification_history: list[DeviceVerificationHistoryItem] = Field(default_factory=list)


class DeviceRegisterRequest(BaseModel):
    """Browser/client registration payload — strictly excludes trust_status & trust_score."""

    model_config = ConfigDict(extra="forbid")

    client_device_uuid: str | None = Field(default=None, min_length=8, max_length=64)
    name: str = Field(min_length=2, max_length=150)
    device_type: str = Field(default="Browser", min_length=2, max_length=40)
    os_family: str = Field(default="Unknown", min_length=2, max_length=40)
    os_version: str | None = Field(default=None, max_length=80)
    browser: str | None = Field(default=None, max_length=80)
    network_zone: str | None = Field(default=None, max_length=120)

    @field_validator("client_device_uuid", "name", "device_type", "os_family")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field must not be blank.")
        return cleaned


class DeviceHeartbeatRequest(BaseModel):
    """Updates observed web/HTTP metadata only — never modifies trust status or score."""

    model_config = ConfigDict(extra="forbid")

    os_family: str | None = Field(default=None, min_length=2, max_length=40)
    os_version: str | None = Field(default=None, max_length=80)
    browser: str | None = Field(default=None, max_length=80)
    network_zone: str | None = Field(default=None, max_length=120)


class DeviceActionRequest(BaseModel):
    """Operator action payload for approve / untrust / revoke."""

    model_config = ConfigDict(extra="forbid")

    reason: str | None = Field(default=None, max_length=500)


class DeviceTrustLookupResponse(BaseModel):
    """Authoritative device trust response for PDP/admin diagnostics."""

    device_id: UUID | None = None
    user_id: UUID
    client_device_uuid: str | None = None
    trust_status: DeviceTrustStatus
    trust_score: int
    is_simulated_posture: bool = True
    last_seen_at: datetime | None = None
