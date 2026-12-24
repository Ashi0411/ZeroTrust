"""Pydantic schemas for Risk Assessment Engine (`/api/risk`).

Security note: `RiskEvaluateRequest` enforces `extra="forbid"` so any client
request attempting to inject `risk_score`, `score`, `risk_level`, `trust_status`,
`trust_score`, or `decision` is strictly rejected with 422 VALIDATION_ERROR.
"""

from datetime import datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import AccessDecision, AlertSource, AlertStatus, DeviceTrustStatus, RiskLevel


class RiskSortField(StrEnum):
    CREATED_AT = "created_at"
    SCORE = "score"


class RiskFactorDefinition(BaseModel):
    id: str
    label: str
    weight: int
    description: str
    is_simulated: bool = False


class RiskFactorContribution(BaseModel):
    id: str
    label: str
    weight: int
    contribution: int
    triggered: bool
    detail: str
    is_simulated: bool = False


class RiskUserSummary(BaseModel):
    id: UUID
    email: str
    full_name: str
    department: str | None = None


class RiskDeviceSummary(BaseModel):
    id: UUID
    name: str
    os_family: str
    trust_status: DeviceTrustStatus
    trust_score: int


class RiskEvaluateRequest(BaseModel):
    """Context identifiers for backend risk evaluation — never accepts scores or trust states."""

    model_config = ConfigDict(extra="forbid")

    user_id: UUID | None = None
    client_device_uuid: str | None = Field(default=None, min_length=8, max_length=64)
    device_id: UUID | None = None
    resource_id: UUID | None = None
    resource_code: str | None = Field(default=None, max_length=120)
    access_request_id: UUID | None = None
    ip_address: str | None = Field(default=None, max_length=64)
    evaluated_at: datetime | None = None


class RiskAssessmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    device_id: UUID | None = None
    access_request_id: UUID | None = None
    score: int
    risk_level: RiskLevel
    recommended_action: AccessDecision
    factors: list[RiskFactorContribution] = Field(default_factory=list)
    created_at: datetime
    user: RiskUserSummary | None = None
    device: RiskDeviceSummary | None = None


class RiskEvaluateResponse(RiskAssessmentResponse):
    alert_created: bool = False
    alert_id: UUID | None = None
    scoring_methodology: str = "rule_based_prototype_v1"
    mfa_reevaluation_note: str = (
        "Successful step-up MFA does not automatically grant access; policies, device trust, "
        "and contextual risk signals are re-evaluated by the PDP before final authorization."
    )


class RiskAlertResponse(BaseModel):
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


class RiskBandStat(BaseModel):
    level: RiskLevel
    range_label: str
    count: int


class RiskDecisionStat(BaseModel):
    decision: AccessDecision
    count: int


class RiskFactorFrequencyStat(BaseModel):
    id: str
    label: str
    weight: int
    triggered_count: int


class RiskStatsResponse(BaseModel):
    total_assessments: int
    average_score: float
    open_risk_alerts: int
    distribution: list[RiskBandStat]
    decisions: list[RiskDecisionStat]
    factor_frequency: list[RiskFactorFrequencyStat]
    factor_catalog: list[RiskFactorDefinition]
    scoring_methodology: str = "rule_based_prototype_v1"
    weights_disclaimer: str = (
        "Deterministic rule-based prototype weights (total = 100); not ML-based and not "
        "production-calibrated."
    )
