"""Risk Assessment Engine implementing `RiskAssessmentServiceProtocol`.

Methodology:
- Deterministic, explainable rule-based 0-100 scoring (NOT machine learning).
- Prototype factor weights (total = 100) aligned with `INTEGRATION_CONTRACT.md`:
  1. unknown_device          (25): missing/unverified/pending/untrusted/revoked device
  2. unusual_location        (20): source IP subnet unseen in user's historical devices/sessions
  3. repeated_failed_logins  (20): >= 5 failed authentication attempts
  4. abnormal_activity       (15): active UBA anomaly flag from AnalyticsServiceProtocol
  5. unusual_time            (10): UTC hour outside standard working window (07:00-19:00 UTC)
  6. device_posture_issue    (10): simulated posture Fail / >=2 Warnings or UNTRUSTED/REVOKED device
- Risk Bands & Recommended Action:
  - LOW      (0-29)   -> ALLOW
  - MEDIUM   (30-69)  -> STEP_UP_MFA (triggers full PDP re-evaluation; never auto-grants)
  - HIGH     (70-89)  -> DENY (+ unified `security_alerts` with `source="RISK"`)
  - CRITICAL (90-100) -> DENY (+ unified `security_alerts` with `source="RISK"`)
"""

import ipaddress
import logging
import math
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import status
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.enums import (
    AccessDecision,
    AlertSource,
    AlertStatus,
    DeviceTrustStatus,
    RiskLevel,
)
from app.core.exceptions import AppException
from app.database.base import utc_now
from app.models.auth import UserSession
from app.models.device import Device
from app.models.monitoring import SecurityAlert, SecurityEvent
from app.models.risk import RiskAssessment
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.risk import (
    RiskAlertResponse,
    RiskAssessmentResponse,
    RiskBandStat,
    RiskDecisionStat,
    RiskDeviceSummary,
    RiskEvaluateRequest,
    RiskEvaluateResponse,
    RiskFactorContribution,
    RiskFactorDefinition,
    RiskFactorFrequencyStat,
    RiskSortField,
    RiskStatsResponse,
    RiskUserSummary,
)
from app.schemas.user import SortOrder
from app.services.device_service import DeviceTrustService, device_service
from app.services.integrations import (
    AnalyticsServiceProtocol,
    AnomalySummary,
    DeviceTrustResult,
    RiskResult,
    SecurityMonitoringServiceProtocol,
)

logger = logging.getLogger("zerotrust.risk")

BUSINESS_HOURS_START_UTC = 7
BUSINESS_HOURS_END_UTC = 19
FAILED_LOGIN_THRESHOLD = 5

RISK_FACTOR_CATALOG: tuple[RiskFactorDefinition, ...] = (
    RiskFactorDefinition(
        id="unknown_device",
        label="Unknown or untrusted device",
        weight=25,
        description="Device is unregistered, PENDING approval, UNTRUSTED, or REVOKED.",
    ),
    RiskFactorDefinition(
        id="unusual_location",
        label="Unusual IP / network location",
        weight=20,
        description="Source IP subnet does not match the user's known historical devices or sessions.",
    ),
    RiskFactorDefinition(
        id="repeated_failed_logins",
        label="Repeated failed login attempts (5+)",
        weight=20,
        description="User account has 5 or more recent failed authentication attempts.",
    ),
    RiskFactorDefinition(
        id="abnormal_activity",
        label="Abnormal user behaviour (UBA)",
        weight=15,
        description="Active rule-based behavioural anomaly flag reported by UBA.",
    ),
    RiskFactorDefinition(
        id="unusual_time",
        label="Unusual access time",
        weight=10,
        description="Access evaluated outside standard working window (07:00-19:00 UTC).",
    ),
    RiskFactorDefinition(
        id="device_posture_issue",
        label="Device security posture issue (simulated)",
        weight=10,
        description="Simulated endpoint posture reports failing or degraded baseline checks.",
        is_simulated=True,
    ),
)

_BAND_RANGES: tuple[tuple[RiskLevel, str], ...] = (
    (RiskLevel.LOW, "0-29"),
    (RiskLevel.MEDIUM, "30-69"),
    (RiskLevel.HIGH, "70-89"),
    (RiskLevel.CRITICAL, "90-100"),
)

_SORT_COLUMNS = {
    RiskSortField.CREATED_AT: RiskAssessment.created_at,
    RiskSortField.SCORE: RiskAssessment.score,
}


def classify_risk_score(score: int) -> tuple[RiskLevel, AccessDecision]:
    """Map numeric 0-100 risk score to canonical RiskLevel and recommended AccessDecision."""
    clamped = max(0, min(100, int(score)))
    if clamped <= 29:
        return RiskLevel.LOW, AccessDecision.ALLOW
    if clamped <= 69:
        return RiskLevel.MEDIUM, AccessDecision.STEP_UP_MFA
    if clamped <= 89:
        return RiskLevel.HIGH, AccessDecision.DENY
    return RiskLevel.CRITICAL, AccessDecision.DENY


def _ip_subnet_key(raw_ip: str | None) -> str | None:
    if not raw_ip or not raw_ip.strip():
        return None
    cleaned = raw_ip.strip()
    try:
        ip_obj = ipaddress.ip_address(cleaned)
        if isinstance(ip_obj, ipaddress.IPv4Address):
            network = ipaddress.ip_network(f"{cleaned}/24", strict=False)
            return str(network)
        network = ipaddress.ip_network(f"{cleaned}/64", strict=False)
        return str(network)
    except ValueError:
        return cleaned.lower()


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


class _DefaultNoOpAnalytics:
    """Fallback UBA provider until Prompt 05 registers the live rule-based UBA service."""

    def get_anomaly_flags(
        self,
        db: Session,
        user_id: UUID,
        window_minutes: int = 60,
    ) -> AnomalySummary:
        return AnomalySummary(
            active_count=0,
            max_severity=None,
            has_abnormal_activity=False,
            flags=[],
        )


class RiskAssessmentService:
    """Authoritative rule-based Risk Assessment Engine and RISK alert producer."""

    def __init__(
        self,
        device_trust_service: DeviceTrustService | None = None,
        analytics_service: AnalyticsServiceProtocol | None = None,
        monitoring_service: SecurityMonitoringServiceProtocol | None = None,
    ) -> None:
        self._devices = device_trust_service or device_service
        self._analytics: AnalyticsServiceProtocol = analytics_service or _DefaultNoOpAnalytics()
        self._monitoring = monitoring_service

    def set_analytics_service(self, analytics_service: AnalyticsServiceProtocol) -> None:
        """Attach the live UBA service once initialized in the modular monolith."""
        self._analytics = analytics_service

    def set_monitoring_service(self, monitoring_service: SecurityMonitoringServiceProtocol) -> None:
        """Attach the live Security Monitoring service for audit logging."""
        self._monitoring = monitoring_service

    @staticmethod
    def _has_posture_issue(device: Device | None, device_result: DeviceTrustResult) -> tuple[bool, str]:
        if device_result.trust_status in (DeviceTrustStatus.UNTRUSTED, DeviceTrustStatus.REVOKED):
            return (
                True,
                f"Device trust status is {device_result.trust_status.value} with degraded simulated posture.",
            )
        if device is None:
            return False, "No registered endpoint posture snapshot available."

        snapshot = device.posture_snapshot or {}
        checks = snapshot.get("checks", [])
        if not isinstance(checks, list):
            return False, "Simulated posture checks within baseline."

        fail_count = sum(1 for c in checks if isinstance(c, dict) and c.get("status") == "Fail")
        warn_count = sum(1 for c in checks if isinstance(c, dict) and c.get("status") == "Warning")
        if fail_count > 0:
            return True, f"{fail_count} simulated posture check(s) reported Fail."
        if warn_count >= 2:
            return True, f"{warn_count} simulated posture checks reported Warning."
        return False, "Simulated posture baseline checks reported compliant."

    @staticmethod
    def _is_unusual_location(
        db: Session,
        *,
        user_id: UUID,
        current_ip: str | None,
        exclude_device_id: UUID | None = None,
    ) -> tuple[bool, str]:
        current_subnet = _ip_subnet_key(current_ip)
        if not current_subnet:
            return False, "No client IP address available for network baseline comparison."

        device_stmt = select(Device.ip_address).where(
            Device.user_id == user_id,
            Device.ip_address.is_not(None),
        )
        if exclude_device_id is not None:
            device_stmt = device_stmt.where(Device.id != exclude_device_id)

        known_ips = set(db.scalars(device_stmt).all())
        session_ips = set(
            db.scalars(
                select(UserSession.ip_address).where(
                    UserSession.user_id == user_id,
                    UserSession.ip_address.is_not(None),
                )
            ).all()
        )
        known_subnets = {
            subnet for ip in (known_ips | session_ips) if (subnet := _ip_subnet_key(ip)) is not None
        }

        if not known_subnets:
            return False, f"First observed network subnet ({current_subnet}); establishing baseline."
        if current_subnet not in known_subnets:
            return (
                True,
                f"Source IP {current_ip} (subnet {current_subnet}) is outside user's known network history.",
            )
        return False, f"Source IP {current_ip} matches user's known network baseline."

    # ------------------------------------------------------------------
    # Typed in-process PDP contract (`RiskAssessmentServiceProtocol`)
    # ------------------------------------------------------------------

    def evaluate_risk(
        self,
        db: Session,
        user_id: UUID,
        device_result: DeviceTrustResult,
        resource_context: dict[str, Any],
        request_meta: dict[str, Any],
    ) -> RiskResult:
        """Compute deterministic 0-100 risk score, persist assessment, and emit RISK alerts."""
        assessment, _alert = self._evaluate_and_persist(
            db,
            user_id=user_id,
            device_result=device_result,
            resource_context=resource_context,
            request_meta=request_meta,
        )
        return RiskResult(
            assessment_id=assessment.id,
            score=assessment.score,
            risk_level=assessment.risk_level,
            recommended_action=assessment.recommended_action,
            factors=assessment.factors,
        )

    def _evaluate_and_persist(
        self,
        db: Session,
        *,
        user_id: UUID,
        device_result: DeviceTrustResult,
        resource_context: dict[str, Any],
        request_meta: dict[str, Any],
    ) -> tuple[RiskAssessment, SecurityAlert | None]:
        user = db.get(User, user_id)
        if user is None:
            raise AppException(
                code="USER_NOT_FOUND",
                message="Target user for risk assessment does not exist.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        device = db.get(Device, device_result.device_id) if device_result.device_id else None
        ip_address = request_meta.get("ip_address")
        evaluated_at = _as_utc(request_meta.get("evaluated_at") or utc_now())
        access_request_id = resource_context.get("access_request_id")
        resource_id = resource_context.get("resource_id")
        resource_code = resource_context.get("resource_code")

        contributions: list[RiskFactorContribution] = []

        # 1. Unknown / untrusted device (25)
        unknown_triggered = (
            device_result.device_id is None
            or device_result.trust_status != DeviceTrustStatus.TRUSTED
        )
        unknown_detail = (
            f"Device trust status is {device_result.trust_status.value} "
            f"(score {device_result.trust_score}/100)."
            if device_result.device_id is not None
            else "Request originated from an unregistered or missing client device ID."
        )
        contributions.append(
            RiskFactorContribution(
                id="unknown_device",
                label="Unknown or untrusted device",
                weight=25,
                contribution=25 if unknown_triggered else 0,
                triggered=unknown_triggered,
                detail=unknown_detail,
            )
        )

        # 2. Unusual location / IP subnet (20)
        exclude_id = (
            device.id
            if device is not None and device.trust_status != DeviceTrustStatus.TRUSTED
            else None
        )
        unusual_loc, loc_detail = self._is_unusual_location(
            db,
            user_id=user.id,
            current_ip=ip_address,
            exclude_device_id=exclude_id,
        )
        contributions.append(
            RiskFactorContribution(
                id="unusual_location",
                label="Unusual IP / network location",
                weight=20,
                contribution=20 if unusual_loc else 0,
                triggered=unusual_loc,
                detail=loc_detail,
            )
        )

        # 3. Repeated failed logins >= 5 (20) — checks account counter & recent login_history
        history_failures = 0
        count_fn = getattr(self._analytics, "count_recent_failed_logins", None)
        if callable(count_fn):
            history_failures = int(count_fn(db, user.id, 30) or 0)
        failed_attempts = max(int(user.failed_login_attempts or 0), history_failures)
        failed_triggered = failed_attempts >= FAILED_LOGIN_THRESHOLD
        failed_detail = (
            f"{failed_attempts} failed login attempts recorded "
            f"(threshold >= {FAILED_LOGIN_THRESHOLD})."
            if failed_triggered
            else (
                f"{failed_attempts} failed login attempt(s) recorded "
                f"(below threshold {FAILED_LOGIN_THRESHOLD})."
            )
        )
        contributions.append(
            RiskFactorContribution(
                id="repeated_failed_logins",
                label="Repeated failed login attempts (5+)",
                weight=20,
                contribution=20 if failed_triggered else 0,
                triggered=failed_triggered,
                detail=failed_detail,
            )
        )

        # 4. Abnormal user behaviour via UBA protocol (15)
        anomaly_summary = self._analytics.get_anomaly_flags(db, user.id, window_minutes=60)
        abnormal_triggered = bool(anomaly_summary.has_abnormal_activity)
        abnormal_detail = (
            f"{anomaly_summary.active_count} active UBA anomaly flag(s) detected: "
            f"{', '.join(anomaly_summary.flags) or anomaly_summary.max_severity or 'active'}."
            if abnormal_triggered
            else "No active UBA behavioural anomalies in the trailing 60-minute window."
        )
        contributions.append(
            RiskFactorContribution(
                id="abnormal_activity",
                label="Abnormal user behaviour (UBA)",
                weight=15,
                contribution=15 if abnormal_triggered else 0,
                triggered=abnormal_triggered,
                detail=abnormal_detail,
            )
        )

        # 5. Unusual access time outside 07:00-19:00 UTC (10)
        hour_utc = evaluated_at.hour
        unusual_time = not (BUSINESS_HOURS_START_UTC <= hour_utc < BUSINESS_HOURS_END_UTC)
        time_detail = (
            f"Evaluated at {evaluated_at.strftime('%H:%M UTC')}, outside standard "
            f"{BUSINESS_HOURS_START_UTC:02d}:00-{BUSINESS_HOURS_END_UTC:02d}:00 UTC window."
            if unusual_time
            else f"Evaluated at {evaluated_at.strftime('%H:%M UTC')}, within standard working hours."
        )
        contributions.append(
            RiskFactorContribution(
                id="unusual_time",
                label="Unusual access time",
                weight=10,
                contribution=10 if unusual_time else 0,
                triggered=unusual_time,
                detail=time_detail,
            )
        )

        # 6. Simulated device security posture issue (10)
        posture_issue, posture_detail = self._has_posture_issue(device, device_result)
        contributions.append(
            RiskFactorContribution(
                id="device_posture_issue",
                label="Device security posture issue (simulated)",
                weight=10,
                contribution=10 if posture_issue else 0,
                triggered=posture_issue,
                detail=posture_detail,
                is_simulated=True,
            )
        )

        total_score = min(100, sum(item.contribution for item in contributions))
        risk_level, recommended_action = classify_risk_score(total_score)

        assessment = RiskAssessment(
            user_id=user.id,
            device_id=device.id if device is not None else None,
            access_request_id=access_request_id,
            score=total_score,
            risk_level=risk_level,
            recommended_action=recommended_action,
            factors=[item.model_dump() for item in contributions],
            created_at=evaluated_at,
        )
        db.add(assessment)
        db.flush()

        alert: SecurityAlert | None = None
        if risk_level in (RiskLevel.HIGH, RiskLevel.CRITICAL):
            triggered_labels = [item.label for item in contributions if item.triggered]
            event = SecurityEvent(
                event_type="HIGH_RISK_ASSESSMENT",
                severity=risk_level.value,
                user_id=user.id,
                device_id=device.id if device is not None else None,
                resource_id=resource_id,
                decision=recommended_action,
                summary=(
                    f"{risk_level.value} contextual risk ({total_score}/100) for {user.email}"
                    + (f" targeting {resource_code}" if resource_code else "")
                ),
                details={
                    "assessment_id": str(assessment.id),
                    "score": total_score,
                    "risk_level": risk_level.value,
                    "recommended_action": recommended_action.value,
                    "triggered_factors": triggered_labels,
                    "ip_address": ip_address,
                },
                created_at=evaluated_at,
            )
            db.add(event)
            db.flush()

            alert = SecurityAlert(
                source=AlertSource.RISK,
                severity=risk_level.value,
                status=AlertStatus.OPEN,
                title=f"{risk_level.value} risk score ({total_score}/100) detected for {user.email}",
                description=(
                    f"Rule-based risk engine scored request at {total_score}/100 ({risk_level.value}) "
                    f"and recommended {recommended_action.value}. Triggered factors: "
                    f"{', '.join(triggered_labels) or 'none'}."
                ),
                user_id=user.id,
                related_event_id=event.id,
                related_assessment_id=assessment.id,
                created_at=evaluated_at,
            )
            db.add(alert)

        db.commit()
        db.refresh(assessment)
        if alert is not None:
            db.refresh(alert)

        logger.info(
            "risk_assessment_evaluated",
            extra={
                "extra_fields": {
                    "assessment_id": str(assessment.id),
                    "user_id": str(user.id),
                    "score": total_score,
                    "risk_level": risk_level.value,
                    "recommended_action": recommended_action.value,
                    "alert_created": alert is not None,
                }
            },
        )
        return assessment, alert

    # ------------------------------------------------------------------
    # REST API operations
    # ------------------------------------------------------------------

    @staticmethod
    def _hydrate_responses(
        db: Session, assessments: list[RiskAssessment]
    ) -> list[RiskAssessmentResponse]:
        if not assessments:
            return []
        user_ids = {a.user_id for a in assessments}
        device_ids = {a.device_id for a in assessments if a.device_id is not None}

        users_by_id = {
            u.id: RiskUserSummary(
                id=u.id,
                email=u.email,
                full_name=u.full_name,
                department=u.department,
            )
            for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()
        }
        devices_by_id = (
            {
                d.id: RiskDeviceSummary(
                    id=d.id,
                    name=d.name,
                    os_family=d.os_family,
                    trust_status=d.trust_status,
                    trust_score=d.trust_score,
                )
                for d in db.scalars(select(Device).where(Device.id.in_(device_ids))).all()
            }
            if device_ids
            else {}
        )

        results: list[RiskAssessmentResponse] = []
        for a in assessments:
            factors = [RiskFactorContribution.model_validate(f) for f in (a.factors or [])]
            results.append(
                RiskAssessmentResponse(
                    id=a.id,
                    user_id=a.user_id,
                    device_id=a.device_id,
                    access_request_id=a.access_request_id,
                    score=a.score,
                    risk_level=a.risk_level,
                    recommended_action=a.recommended_action,
                    factors=factors,
                    created_at=a.created_at,
                    user=users_by_id.get(a.user_id),
                    device=devices_by_id.get(a.device_id) if a.device_id else None,
                )
            )
        return results

    def evaluate_from_api(
        self,
        db: Session,
        *,
        payload: RiskEvaluateRequest,
        default_user_id: UUID,
        header_device_uuid: str | None,
        request_ip: str | None,
        user_agent: str | None,
    ) -> RiskEvaluateResponse:
        target_user_id = payload.user_id or default_user_id
        effective_ip = payload.ip_address or request_ip

        if payload.device_id is not None:
            device = db.get(Device, payload.device_id)
            if device is None or device.user_id != target_user_id:
                device_result = DeviceTrustResult(
                    device_id=None,
                    trust_status=DeviceTrustStatus.UNTRUSTED,
                    trust_score=0,
                    is_simulated_posture=True,
                    last_seen_at=None,
                )
            else:
                posture = device.posture_snapshot or {}
                device_result = DeviceTrustResult(
                    device_id=device.id,
                    trust_status=device.trust_status,
                    trust_score=device.trust_score,
                    is_simulated_posture=bool(posture.get("is_simulated", True)),
                    last_seen_at=device.last_seen_at,
                )
        else:
            effective_uuid = payload.client_device_uuid or header_device_uuid
            device_result = self._devices.get_device_trust(
                db,
                user_id=target_user_id,
                client_device_uuid=effective_uuid,
                ip_address=effective_ip,
                user_agent=user_agent,
                auto_record_unknown=False,
            )

        assessment, alert = self._evaluate_and_persist(
            db,
            user_id=target_user_id,
            device_result=device_result,
            resource_context={
                "resource_id": payload.resource_id,
                "resource_code": payload.resource_code,
                "access_request_id": payload.access_request_id,
            },
            request_meta={
                "ip_address": effective_ip,
                "evaluated_at": payload.evaluated_at or utc_now(),
            },
        )
        hydrated = self._hydrate_responses(db, [assessment])[0]
        return RiskEvaluateResponse(
            **hydrated.model_dump(),
            alert_created=alert is not None,
            alert_id=alert.id if alert is not None else None,
        )

    def list_assessments(
        self,
        db: Session,
        *,
        search: str | None = None,
        risk_level: RiskLevel | None = None,
        recommended_action: AccessDecision | None = None,
        user_id: UUID | None = None,
        from_date: datetime | None = None,
        to_date: datetime | None = None,
        sort_by: RiskSortField = RiskSortField.CREATED_AT,
        sort_order: SortOrder = SortOrder.DESC,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[RiskAssessmentResponse]:
        stmt = select(RiskAssessment)

        if user_id is not None:
            stmt = stmt.where(RiskAssessment.user_id == user_id)
        if risk_level is not None:
            stmt = stmt.where(RiskAssessment.risk_level == risk_level)
        if recommended_action is not None:
            stmt = stmt.where(RiskAssessment.recommended_action == recommended_action)
        if from_date is not None:
            stmt = stmt.where(RiskAssessment.created_at >= _as_utc(from_date))
        if to_date is not None:
            stmt = stmt.where(RiskAssessment.created_at <= _as_utc(to_date))

        if search and search.strip():
            pattern = f"%{search.strip()}%"
            user_subq = select(User.id).where(
                or_(User.email.ilike(pattern), User.full_name.ilike(pattern))
            )
            device_subq = select(Device.id).where(Device.name.ilike(pattern))
            stmt = stmt.where(
                or_(
                    RiskAssessment.user_id.in_(user_subq),
                    RiskAssessment.device_id.in_(device_subq),
                )
            )

        total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0

        sort_col = _SORT_COLUMNS[sort_by]
        order_expr = asc(sort_col) if sort_order == SortOrder.ASC else desc(sort_col)
        offset = (page - 1) * page_size

        rows = list(
            db.scalars(
                stmt.order_by(order_expr, asc(RiskAssessment.id)).offset(offset).limit(page_size)
            ).all()
        )
        items = self._hydrate_responses(db, rows)
        return PaginatedResponse[RiskAssessmentResponse](
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def get_assessment(self, db: Session, assessment_id: UUID) -> RiskAssessmentResponse:
        assessment = db.get(RiskAssessment, assessment_id)
        if assessment is None:
            raise AppException(
                code="ASSESSMENT_NOT_FOUND",
                message="Risk assessment not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return self._hydrate_responses(db, [assessment])[0]

    def get_stats(self, db: Session) -> RiskStatsResponse:
        assessments = list(db.scalars(select(RiskAssessment)).all())
        total = len(assessments)
        avg_score = round(sum(a.score for a in assessments) / total, 1) if total > 0 else 0.0

        band_counts = {level: 0 for level, _ in _BAND_RANGES}
        decision_counts = {d: 0 for d in AccessDecision}
        factor_counts = {f.id: 0 for f in RISK_FACTOR_CATALOG}

        for a in assessments:
            band_counts[a.risk_level] = band_counts.get(a.risk_level, 0) + 1
            decision_counts[a.recommended_action] = decision_counts.get(a.recommended_action, 0) + 1
            for f in a.factors or []:
                if isinstance(f, dict) and f.get("triggered") and f.get("id") in factor_counts:
                    factor_counts[f["id"]] += 1

        open_alerts = int(
            db.scalar(
                select(func.count(SecurityAlert.id)).where(
                    SecurityAlert.source == AlertSource.RISK,
                    SecurityAlert.status == AlertStatus.OPEN,
                )
            )
            or 0
        )

        return RiskStatsResponse(
            total_assessments=total,
            average_score=avg_score,
            open_risk_alerts=open_alerts,
            distribution=[
                RiskBandStat(level=level, range_label=label, count=band_counts[level])
                for level, label in _BAND_RANGES
            ],
            decisions=[
                RiskDecisionStat(decision=d, count=decision_counts[d])
                for d in (AccessDecision.ALLOW, AccessDecision.STEP_UP_MFA, AccessDecision.DENY)
            ],
            factor_frequency=[
                RiskFactorFrequencyStat(
                    id=f.id,
                    label=f.label,
                    weight=f.weight,
                    triggered_count=factor_counts[f.id],
                )
                for f in RISK_FACTOR_CATALOG
            ],
            factor_catalog=list(RISK_FACTOR_CATALOG),
        )

    def list_risk_alerts(
        self,
        db: Session,
        *,
        alert_status: AlertStatus | None = None,
        severity: str | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[RiskAlertResponse]:
        stmt = select(SecurityAlert).where(SecurityAlert.source == AlertSource.RISK)

        if alert_status is not None:
            stmt = stmt.where(SecurityAlert.status == alert_status)
        if severity and severity.strip():
            stmt = stmt.where(func.upper(SecurityAlert.severity) == severity.strip().upper())
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(SecurityAlert.title.ilike(pattern), SecurityAlert.description.ilike(pattern))
            )

        total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        offset = (page - 1) * page_size

        alerts = list(
            db.scalars(
                stmt.order_by(desc(SecurityAlert.created_at), asc(SecurityAlert.id))
                .offset(offset)
                .limit(page_size)
            ).all()
        )
        return PaginatedResponse[RiskAlertResponse](
            items=[RiskAlertResponse.model_validate(a) for a in alerts],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def acknowledge_risk_alert(
        self, db: Session, *, alert_id: UUID, actor_id: UUID
    ) -> RiskAlertResponse:
        alert = db.scalar(
            select(SecurityAlert).where(
                SecurityAlert.id == alert_id,
                SecurityAlert.source == AlertSource.RISK,
            )
        )
        if alert is None:
            raise AppException(
                code="ALERT_NOT_FOUND",
                message="Risk alert not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if alert.status == AlertStatus.RESOLVED:
            raise AppException(
                code="ALERT_ALREADY_RESOLVED",
                message="Resolved alerts cannot be acknowledged.",
                status_code=status.HTTP_409_CONFLICT,
            )

        alert.status = AlertStatus.ACKNOWLEDGED
        alert.acknowledged_by = actor_id
        db.commit()
        db.refresh(alert)

        if self._monitoring is not None:
            self._monitoring.record_audit_log(
                db,
                actor_id=actor_id,
                action="risk_alert_acknowledged",
                target_type="security_alert",
                target_id=str(alert.id),
                metadata={"source": AlertSource.RISK.value},
            )
        return RiskAlertResponse.model_validate(alert)


risk_service = RiskAssessmentService()
