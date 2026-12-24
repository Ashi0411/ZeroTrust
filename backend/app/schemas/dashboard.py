"""Pydantic schemas for Main Dashboard Stats (`/api/dashboard/stats`)."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.core.enums import AccessDecision, AlertSource, DeviceTrustStatus, RiskLevel


class DashboardSummaryKPIs(BaseModel):
    total_users: int
    active_users: int
    registered_devices: int
    trusted_devices: int
    trusted_device_percent: int
    active_sessions: int
    high_risk_events: int
    open_alerts: int
    critical_alerts: int
    active_anomalies: int
    average_risk_score: float


class DashboardActivityPoint(BaseModel):
    label: str
    authentications: int
    decisions: int
    alerts: int


class DashboardRiskBand(BaseModel):
    level: RiskLevel
    count: int


class DashboardDeviceTrustBand(BaseModel):
    status: DeviceTrustStatus
    count: int
    percent: int


class DashboardAlertSourceCount(BaseModel):
    source: AlertSource
    count: int


class DashboardRecentEvent(BaseModel):
    id: UUID
    event_type: str
    severity: str
    decision: AccessDecision | None = None
    summary: str
    user_email: str | None = None
    created_at: datetime


class DashboardWatchedDevice(BaseModel):
    id: UUID
    name: str
    os_family: str
    owner_email: str | None = None
    trust_score: int
    trust_status: DeviceTrustStatus


class DashboardStatsResponse(BaseModel):
    generated_at: datetime
    summary: DashboardSummaryKPIs
    activity: dict[str, list[DashboardActivityPoint]] = Field(default_factory=dict)
    risk_distribution: list[DashboardRiskBand] = Field(default_factory=list)
    device_trust: list[DashboardDeviceTrustBand] = Field(default_factory=list)
    alerts_by_source: list[DashboardAlertSourceCount] = Field(default_factory=list)
    recent_events: list[DashboardRecentEvent] = Field(default_factory=list)
    watched_devices: list[DashboardWatchedDevice] = Field(default_factory=list)
