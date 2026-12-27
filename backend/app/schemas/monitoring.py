"""Pydantic schemas for Security Monitoring, Unified Alerts, and Append-Only Audit Logs."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import AccessDecision, AlertSource, AlertStatus


class MonitoringUserSummary(BaseModel):
    id: UUID
    email: str
    full_name: str
    department: str | None = None


class SecurityEventIngestRequest(BaseModel):
    """Ingests PDP access decisions (`ALLOW`/`STEP_UP_MFA`/`DENY`) or IAM/policy change events."""

    model_config = ConfigDict(extra="forbid")

    event_type: str = Field(min_length=2, max_length=80)
    severity: str = Field(default="MEDIUM", pattern="^(LOW|MEDIUM|HIGH|CRITICAL)$")
    source: AlertSource = AlertSource.PDP
    user_id: UUID | None = None
    device_id: UUID | None = None
    resource_id: UUID | None = None
    decision: AccessDecision | None = None
    summary: str = Field(min_length=3, max_length=500)
    details: dict[str, Any] = Field(default_factory=dict)
    create_alert: bool | None = None
    created_at: datetime | None = None


class SecurityEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    event_type: str
    severity: str
    user_id: UUID | None = None
    device_id: UUID | None = None
    resource_id: UUID | None = None
    decision: AccessDecision | None = None
    summary: str
    details: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    user: MonitoringUserSummary | None = None


class SecurityEventIngestResponse(BaseModel):
    event: SecurityEventResponse
    audit_log_id: UUID
    alert_created: bool = False
    alert_id: UUID | None = None


class SecurityAlertResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source: AlertSource
    severity: str
    status: AlertStatus
    title: str
    description: str
    user_id: UUID | None = None
    related_event_id: UUID | None = None
    related_assessment_id: UUID | None = None
    acknowledged_by: UUID | None = None
    resolved_at: datetime | None = None
    created_at: datetime
    user: MonitoringUserSummary | None = None


class AlertActionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    note: str | None = Field(default=None, max_length=500)


class AuditLogResponse(BaseModel):
    """Read-only view of an immutable append-only audit log entry."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    actor_user_id: UUID | None = None
    action: str
    target_type: str
    target_id: str | None = None
    ip_address: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    actor: MonitoringUserSummary | None = None
