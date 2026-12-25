"""Typed in-process service protocols and fallback adapters for modular monolith integration.

These interfaces match Section 6 of `docs/architecture/INTEGRATION_CONTRACT.md`
so Minal's PDP/PEP calls Ashinshana's Device Trust, Risk, UBA, and Security
Monitoring modules directly inside the FastAPI process once merged.
"""

import logging
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Protocol
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.enums import AccessDecision, AlertSource, DeviceTrustStatus, RiskLevel

logger = logging.getLogger("zerotrust.integrations")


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


class FallbackDeviceTrustAdapter:
    """Temporary fail-safe adapter used until Ashinshana's DeviceTrustService is merged.

    Never auto-trusts unknown devices: returns PENDING when a client device UUID
    is supplied, or UNTRUSTED when no device context is present.
    """

    def get_device_trust(
        self,
        db: Session,
        user_id: UUID,
        client_device_uuid: str | None,
    ) -> DeviceTrustResult:
        if client_device_uuid:
            try:
                parsed_id = UUID(client_device_uuid)
            except ValueError:
                parsed_id = None
            return DeviceTrustResult(
                device_id=parsed_id,
                trust_status=DeviceTrustStatus.PENDING,
                trust_score=40,
                is_simulated_posture=True,
            )
        return DeviceTrustResult(
            device_id=None,
            trust_status=DeviceTrustStatus.UNTRUSTED,
            trust_score=10,
            is_simulated_posture=True,
        )


class FallbackRiskAssessmentAdapter:
    """Temporary rule-based adapter used until Ashinshana's RiskAssessmentService is merged."""

    def evaluate_risk(
        self,
        db: Session,
        user_id: UUID,
        device_result: DeviceTrustResult,
        resource_context: dict[str, Any],
        request_meta: dict[str, Any],
    ) -> RiskResult:
        score = 0
        factors: list[dict[str, Any]] = []

        if device_result.trust_status == DeviceTrustStatus.REVOKED:
            score += 75
            factors.append({"id": "revoked_device", "weight": 75, "detail": "Device is revoked."})
        elif device_result.trust_status in (DeviceTrustStatus.PENDING, DeviceTrustStatus.UNTRUSTED):
            score += 35
            factors.append(
                {
                    "id": "unknown_device",
                    "weight": 35,
                    "detail": f"Device status is {device_result.trust_status.value}.",
                }
            )

        if score <= 29:
            level = RiskLevel.LOW
            action = AccessDecision.ALLOW
        elif score <= 69:
            level = RiskLevel.MEDIUM
            action = AccessDecision.STEP_UP_MFA
        elif score <= 89:
            level = RiskLevel.HIGH
            action = AccessDecision.DENY
        else:
            level = RiskLevel.CRITICAL
            action = AccessDecision.DENY

        return RiskResult(
            assessment_id=None,
            score=min(score, 100),
            risk_level=level,
            recommended_action=action,
            factors=factors,
        )


class FallbackSecurityMonitoringAdapter:
    """Fallback structured logger used until Ashinshana's SecurityMonitoringService is merged."""

    def record_access_decision(self, db: Session, event_payload: dict[str, Any]) -> None:
        logger.info("pdp_access_decision", extra={"extra_fields": event_payload})

    def record_audit_log(
        self,
        db: Session,
        actor_id: UUID | None,
        action: str,
        target_type: str,
        target_id: str | None,
        metadata: dict[str, Any] | None = None,
        alert_source: AlertSource | None = None,
    ) -> None:
        logger.info(
            "audit_log_fallback",
            extra={
                "extra_fields": {
                    "actor_id": str(actor_id) if actor_id else None,
                    "action": action,
                    "target_type": target_type,
                    "target_id": target_id,
                    "alert_source": alert_source.value if alert_source else None,
                }
            },
        )


_default_device_trust: DeviceTrustServiceProtocol = FallbackDeviceTrustAdapter()
_default_risk_assessment: RiskAssessmentServiceProtocol = FallbackRiskAssessmentAdapter()
_default_security_monitoring: SecurityMonitoringServiceProtocol = FallbackSecurityMonitoringAdapter()


def register_integration_services(
    *,
    device_trust: DeviceTrustServiceProtocol | None = None,
    risk_assessment: RiskAssessmentServiceProtocol | None = None,
    security_monitoring: SecurityMonitoringServiceProtocol | None = None,
) -> None:
    """Wire real cross-branch service implementations once `feature/risk-device` merges."""
    global _default_device_trust, _default_risk_assessment, _default_security_monitoring
    if device_trust is not None:
        _default_device_trust = device_trust
    if risk_assessment is not None:
        _default_risk_assessment = risk_assessment
    if security_monitoring is not None:
        _default_security_monitoring = security_monitoring


def get_device_trust_service() -> DeviceTrustServiceProtocol:
    return _default_device_trust


def get_risk_assessment_service() -> RiskAssessmentServiceProtocol:
    return _default_risk_assessment


def get_security_monitoring_service() -> SecurityMonitoringServiceProtocol:
    return _default_security_monitoring
