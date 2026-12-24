"""Pydantic schemas for User Behaviour Analytics (`/api/analytics`)."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AnalyticsUserSummary(BaseModel):
    id: UUID
    email: str
    full_name: str
    department: str | None = None


class ActivityIngestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: UUID
    device_id: UUID | None = None
    action: str = Field(min_length=2, max_length=120)
    resource_code: str | None = Field(default=None, max_length=120)
    outcome: str = Field(default="ALLOW", min_length=2, max_length=40)
    ip_address: str | None = Field(default=None, max_length=64)
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime | None = None


class LoginHistoryIngestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: UUID | None = None
    email_attempted: str = Field(min_length=3, max_length=255)
    device_id: UUID | None = None
    success: bool
    failure_reason: str | None = Field(default=None, max_length=255)
    ip_address: str | None = Field(default=None, max_length=64)
    user_agent: str | None = Field(default=None, max_length=512)
    created_at: datetime | None = None


class UserActivityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    device_id: UUID | None = None
    action: str
    resource_code: str | None = None
    outcome: str
    ip_address: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    user: AnalyticsUserSummary | None = None


class LoginHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID | None = None
    email_attempted: str
    device_id: UUID | None = None
    success: bool
    failure_reason: str | None = None
    ip_address: str | None = None
    user_agent: str | None = None
    created_at: datetime


class AnomalyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    anomaly_type: str
    severity: str
    score: int
    description: str
    signal_data: dict[str, Any] = Field(default_factory=dict)
    detected_at: datetime
    resolved_at: datetime | None = None
    user: AnalyticsUserSummary | None = None


class ActivityIngestResponse(BaseModel):
    activity: UserActivityResponse
    anomalies_triggered: list[AnomalyResponse] = Field(default_factory=list)


class LoginHistoryIngestResponse(BaseModel):
    login: LoginHistoryResponse
    anomalies_triggered: list[AnomalyResponse] = Field(default_factory=list)


class BehaviourBaseline(BaseModel):
    typical_hours_utc: str
    known_subnets: list[str] = Field(default_factory=list)
    known_device_count: int = 0
    total_logins: int = 0
    failed_logins: int = 0
    total_activities: int = 0


class UserBehaviourProfileResponse(BaseModel):
    user: AnalyticsUserSummary
    baseline: BehaviourBaseline
    active_anomalies_count: int
    recent_anomalies: list[AnomalyResponse] = Field(default_factory=list)
    recent_logins: list[LoginHistoryResponse] = Field(default_factory=list)
    recent_activities: list[UserActivityResponse] = Field(default_factory=list)
    detection_methodology: str = "rule_based_uba_v1"


class TrendBucket(BaseModel):
    label: str
    normal_logins: int
    unusual_logins: int
    anomalies: int


class HourlyBucket(BaseModel):
    hour: str
    normal: int
    unusual: int


class CategoryCount(BaseModel):
    category: str
    count: int


class AnalyticsTrendsResponse(BaseModel):
    window: str
    monitored_users_count: int
    total_anomalies: int
    active_anomalies: int
    critical_or_high_anomalies: int
    login_trends: list[TrendBucket]
    hourly_activity: list[HourlyBucket]
    activity_categories: list[CategoryCount]
    anomaly_type_counts: list[CategoryCount]
    detection_methodology: str = "rule_based_uba_v1"
