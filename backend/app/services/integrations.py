"""Typed in-process service protocols for modular monolith integration.

These interfaces match Section 6 of `docs/architecture/INTEGRATION_CONTRACT.md`
so Minal's PDP/PEP calls Ashinshana's Device Trust, Risk, UBA, and Security
Monitoring modules directly inside the FastAPI process once merged.
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Protocol
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.enums import AccessDecision, AlertSource, DeviceTrustStatus, RiskLevel


@dataclass(frozen=True)
class DeviceTrustResult:
    device_id: UUID | None
    trust_status: DeviceTrustStatus
    trust_score: int
    is_simulated_posture: bool = True
    last_seen_at: datetime | None = None


@dataclass(frozen=True)
class RiskResult:
    assessment_id: UUID | None
    score: int
    risk_level: RiskLevel
    recommended_action: AccessDecision
    factors: list[dict[str, Any]] = field(default_factory=list)


@dataclass(frozen=True)
class AnomalySummary:
    active_count: int
    max_severity: str | None
    has_abnormal_activity: bool
    flags: list[str] = field(default_factory=list)


class DeviceTrustServiceProtocol(Protocol):
    def get_device_trust(
        self,
        db: Session,
        user_id: UUID,
        client_device_uuid: str | None,
    ) -> DeviceTrustResult: ...


class RiskAssessmentServiceProtocol(Protocol):
    def evaluate_risk(
        self,
        db: Session,
        user_id: UUID,
        device_result: DeviceTrustResult,
        resource_context: dict[str, Any],
        request_meta: dict[str, Any],
    ) -> RiskResult: ...


class AnalyticsServiceProtocol(Protocol):
    def get_anomaly_flags(
        self,
        db: Session,
        user_id: UUID,
        window_minutes: int = 60,
    ) -> AnomalySummary: ...


class SecurityMonitoringServiceProtocol(Protocol):
    def record_access_decision(
        self,
        db: Session,
        event_payload: dict[str, Any],
    ) -> None: ...

    def record_audit_log(
        self,
        db: Session,
        actor_id: UUID | None,
        action: str,
        target_type: str,
        target_id: str | None,
        metadata: dict[str, Any] | None = None,
        alert_source: AlertSource | None = None,
    ) -> None: ...
