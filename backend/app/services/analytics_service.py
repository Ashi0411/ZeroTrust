"""User Behaviour Analytics (UBA) service implementing `AnalyticsServiceProtocol`.

Detection Methodology (`rule_based_uba_v1` — deterministic rules, NOT ML):
1. REPEATED_FAILED_LOGINS      : >= 5 failed logins within 30 minutes
2. UNUSUAL_LOGIN_TIME          : login hour outside user's historical successful login hours
                                 (or outside 07:00-19:00 UTC when < 3 historical logins)
3. UNUSUAL_LOCATION            : login IP subnet unseen in user's prior successful logins
4. MULTIPLE_DEVICE_USAGE       : >= 3 distinct devices used by same user within 60 minutes
5. NEW_DEVICE_SENSITIVE_ACCESS : access to HIGH/CRITICAL sensitive resource from an untrusted
                                 or newly registered (< 24h) device
6. ABNORMAL_ACCESS_FREQUENCY   : >= 10 activities within a 10-minute rolling window
"""

import ipaddress
import logging
import math
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from fastapi import status
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.enums import (
    AlertSource,
    AlertStatus,
    DeviceTrustStatus,
    ResourceSensitivity,
)
from app.core.exceptions import AppException
from app.database.base import utc_now
from app.models.analytics import Anomaly, LoginHistory, UserActivity
from app.models.device import Device
from app.models.monitoring import SecurityAlert, SecurityEvent
from app.models.policy import Resource
from app.models.user import User
from app.schemas.analytics import (
    ActivityIngestRequest,
    ActivityIngestResponse,
    AnalyticsTrendsResponse,
    AnalyticsUserSummary,
    AnomalyResponse,
    BehaviourBaseline,
    CategoryCount,
    HourlyBucket,
    LoginHistoryIngestRequest,
    LoginHistoryIngestResponse,
    LoginHistoryResponse,
    TrendBucket,
    UserActivityResponse,
    UserBehaviourProfileResponse,
)
from app.schemas.common import PaginatedResponse
from app.services.integrations import AnomalySummary, SecurityMonitoringServiceProtocol

logger = logging.getLogger("zerotrust.analytics")

_SEVERITY_RANK = {"LOW": 1, "MEDIUM": 2, "HIGH": 3, "CRITICAL": 4}
_SENSITIVE_KEYWORDS = ("finance", "confidential", "it-admin", "vault", "secret", "iam-admin")

BURST_FAILED_LOGIN_THRESHOLD = 5
BURST_FAILED_WINDOW_MINUTES = 30
MULTI_DEVICE_THRESHOLD = 3
MULTI_DEVICE_WINDOW_MINUTES = 60
ABNORMAL_FREQUENCY_THRESHOLD = 10
ABNORMAL_FREQUENCY_WINDOW_MINUTES = 10
NEW_DEVICE_WINDOW_HOURS = 24
DEFAULT_WORK_START_UTC = 7
DEFAULT_WORK_END_UTC = 19


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _ip_subnet_key(raw_ip: str | None) -> str | None:
    if not raw_ip or not raw_ip.strip():
        return None
    cleaned = raw_ip.strip()
    try:
        ip_obj = ipaddress.ip_address(cleaned)
        prefix = 24 if isinstance(ip_obj, ipaddress.IPv4Address) else 64
        return str(ipaddress.ip_network(f"{cleaned}/{prefix}", strict=False))
    except ValueError:
        return cleaned.lower()


def _hour_distance(h1: int, h2: int) -> int:
    diff = abs(h1 - h2)
    return min(diff, 24 - diff)


class UserBehaviourAnalyticsService:
    """Rule-based UBA ingestion, baseline profiling, anomaly detection, and trend analytics."""

    def __init__(
        self,
        monitoring_service: SecurityMonitoringServiceProtocol | None = None,
    ) -> None:
        self._monitoring = monitoring_service

    def set_monitoring_service(self, monitoring_service: SecurityMonitoringServiceProtocol) -> None:
        self._monitoring = monitoring_service

    # ------------------------------------------------------------------
    # Typed in-process Risk Engine / PDP contract (`AnalyticsServiceProtocol`)
    # ------------------------------------------------------------------

    def get_anomaly_flags(
        self,
        db: Session,
        user_id: UUID,
        window_minutes: int = 60,
    ) -> AnomalySummary:
        cutoff = utc_now() - timedelta(minutes=max(1, window_minutes))
        rows = list(
            db.scalars(
                select(Anomaly).where(
                    Anomaly.user_id == user_id,
                    Anomaly.resolved_at.is_(None),
                    Anomaly.detected_at >= cutoff,
                )
            ).all()
        )
        if not rows:
            return AnomalySummary(
                active_count=0,
                max_severity=None,
                has_abnormal_activity=False,
                flags=[],
            )

        max_sev = max(rows, key=lambda r: _SEVERITY_RANK.get(r.severity.upper(), 0)).severity.upper()
        unique_flags = sorted({r.anomaly_type for r in rows})
        return AnomalySummary(
            active_count=len(rows),
            max_severity=max_sev,
            has_abnormal_activity=True,
            flags=unique_flags,
        )

    def count_recent_failed_logins(
        self, db: Session, user_id: UUID, window_minutes: int = BURST_FAILED_WINDOW_MINUTES
    ) -> int:
        cutoff = utc_now() - timedelta(minutes=window_minutes)
        return int(
            db.scalar(
                select(func.count(LoginHistory.id)).where(
                    LoginHistory.user_id == user_id,
                    LoginHistory.success.is_(False),
                    LoginHistory.created_at >= cutoff,
                )
            )
            or 0
        )

    # ------------------------------------------------------------------
    # Internal Anomaly Creation & Unified Alerting (`source="UBA"`)
    # ------------------------------------------------------------------

    def _create_anomaly(
        self,
        db: Session,
        *,
        user: User,
        anomaly_type: str,
        severity: str,
        score: int,
        description: str,
        signal_data: dict[str, Any],
        detected_at: datetime,
        device_id: UUID | None = None,
    ) -> Anomaly | None:
        # Deduplicate identical unresolved anomaly types within a 10-minute window.
        dedup_cutoff = detected_at - timedelta(minutes=10)
        existing = db.scalar(
            select(Anomaly.id).where(
                Anomaly.user_id == user.id,
                Anomaly.anomaly_type == anomaly_type,
                Anomaly.resolved_at.is_(None),
                Anomaly.detected_at >= dedup_cutoff,
            )
        )
        if existing is not None:
            return None

        anomaly = Anomaly(
            user_id=user.id,
            anomaly_type=anomaly_type,
            severity=severity.upper(),
            score=max(0, min(100, score)),
            description=description,
            signal_data=signal_data,
            detected_at=detected_at,
        )
        db.add(anomaly)
        db.flush()

        if anomaly.severity in ("HIGH", "CRITICAL"):
            event = SecurityEvent(
                event_type="UBA_ANOMALY_DETECTED",
                severity=anomaly.severity,
                user_id=user.id,
                device_id=device_id,
                summary=f"UBA {anomaly.severity} anomaly ({anomaly_type}) for {user.email}",
                details={
                    "anomaly_id": str(anomaly.id),
                    "anomaly_type": anomaly_type,
                    "score": anomaly.score,
                    **signal_data,
                },
                created_at=detected_at,
            )
            db.add(event)
            db.flush()

            db.add(
                SecurityAlert(
                    source=AlertSource.UBA,
                    severity=anomaly.severity,
                    status=AlertStatus.OPEN,
                    title=f"UBA {anomaly.severity}: {anomaly_type} for {user.email}",
                    description=description,
                    user_id=user.id,
                    related_event_id=event.id,
                    created_at=detected_at,
                )
            )

        return anomaly

    # ------------------------------------------------------------------
    # Login & Activity Ingestion + Rule-Based Anomaly Detection
    # ------------------------------------------------------------------

    def record_login_attempt(
        self,
        db: Session,
        *,
        user_id: UUID | None,
        email_attempted: str,
        device_id: UUID | None,
        success: bool,
        failure_reason: str | None,
        ip_address: str | None,
        user_agent: str | None,
        created_at: datetime | None = None,
    ) -> tuple[LoginHistory, list[Anomaly]]:
        ts = _as_utc(created_at or utc_now())
        normalized_email = email_attempted.strip().lower()

        user: User | None = None
        if user_id is not None:
            user = db.get(User, user_id)
        else:
            user = db.scalar(select(User).where(func.lower(User.email) == normalized_email))

        prior_success_logins: list[LoginHistory] = []
        if user is not None:
            prior_success_logins = list(
                db.scalars(
                    select(LoginHistory)
                    .where(LoginHistory.user_id == user.id, LoginHistory.success.is_(True))
                    .order_by(desc(LoginHistory.created_at))
                    .limit(100)
                ).all()
            )

        login_row = LoginHistory(
            user_id=user.id if user else None,
            email_attempted=normalized_email,
            device_id=device_id,
            success=success,
            failure_reason=failure_reason,
            ip_address=ip_address,
            user_agent=user_agent,
            created_at=ts,
        )
        db.add(login_row)
        db.flush()

        triggered: list[Anomaly] = []
        if user is not None:
            # Rule 1: Burst failed logins (>= 5 in 30m)
            if not success:
                fail_cutoff = ts - timedelta(minutes=BURST_FAILED_WINDOW_MINUTES)
                recent_failures = int(
                    db.scalar(
                        select(func.count(LoginHistory.id)).where(
                            LoginHistory.user_id == user.id,
                            LoginHistory.success.is_(False),
                            LoginHistory.created_at >= fail_cutoff,
                        )
                    )
                    or 0
                )
                if recent_failures >= BURST_FAILED_LOGIN_THRESHOLD:
                    sev = "CRITICAL" if recent_failures >= 8 else "HIGH"
                    score = 95 if sev == "CRITICAL" else 85
                    created = self._create_anomaly(
                        db,
                        user=user,
                        anomaly_type="REPEATED_FAILED_LOGINS",
                        severity=sev,
                        score=score,
                        description=(
                            f"{recent_failures} failed login attempts recorded within "
                            f"{BURST_FAILED_WINDOW_MINUTES} minutes for {user.email}."
                        ),
                        signal_data={"failed_count": recent_failures, "ip_address": ip_address},
                        detected_at=ts,
                        device_id=device_id,
                    )
                    if created:
                        triggered.append(created)

            # Rule 2: Unusual login hour vs user baseline (or default working window)
            if len(prior_success_logins) >= 3:
                baseline_hours = {_as_utc(r.created_at).hour for r in prior_success_logins}
                is_unusual_hour = all(_hour_distance(ts.hour, h) > 2 for h in baseline_hours)
            else:
                baseline_hours = set()
                is_unusual_hour = not (DEFAULT_WORK_START_UTC <= ts.hour < DEFAULT_WORK_END_UTC)

            if is_unusual_hour:
                is_deep_night = ts.hour < 5
                created = self._create_anomaly(
                    db,
                    user=user,
                    anomaly_type="UNUSUAL_LOGIN_TIME",
                    severity="HIGH" if is_deep_night else "MEDIUM",
                    score=78 if is_deep_night else 65,
                    description=(
                        f"Login attempt at {ts.strftime('%H:%M UTC')} deviates from established "
                        f"login hours for {user.email}."
                    ),
                    signal_data={
                        "hour_utc": ts.hour,
                        "baseline_hours": sorted(baseline_hours),
                        "ip_address": ip_address,
                    },
                    detected_at=ts,
                    device_id=device_id,
                )
                if created:
                    triggered.append(created)

            # Rule 3: Unusual IP subnet vs user's prior successful logins
            current_subnet = _ip_subnet_key(ip_address)
            known_subnets = {
                sub for r in prior_success_logins if (sub := _ip_subnet_key(r.ip_address)) is not None
            }
            if current_subnet and known_subnets and current_subnet not in known_subnets:
                created = self._create_anomaly(
                    db,
                    user=user,
                    anomaly_type="UNUSUAL_LOCATION",
                    severity="HIGH",
                    score=80,
                    description=(
                        f"Login from IP {ip_address} (subnet {current_subnet}) outside known "
                        f"network baseline for {user.email}."
                    ),
                    signal_data={
                        "ip_address": ip_address,
                        "subnet": current_subnet,
                        "known_subnets": sorted(known_subnets),
                    },
                    detected_at=ts,
                    device_id=device_id,
                )
                if created:
                    triggered.append(created)

            # Rule 4: Multiple distinct devices in 60 minutes
            if device_id is not None:
                dev_cutoff = ts - timedelta(minutes=MULTI_DEVICE_WINDOW_MINUTES)
                login_devs = set(
                    db.scalars(
                        select(LoginHistory.device_id).where(
                            LoginHistory.user_id == user.id,
                            LoginHistory.device_id.is_not(None),
                            LoginHistory.created_at >= dev_cutoff,
                        )
                    ).all()
                )
                act_devs = set(
                    db.scalars(
                        select(UserActivity.device_id).where(
                            UserActivity.user_id == user.id,
                            UserActivity.device_id.is_not(None),
                            UserActivity.created_at >= dev_cutoff,
                        )
                    ).all()
                )
                distinct_devices = login_devs | act_devs
                if len(distinct_devices) >= MULTI_DEVICE_THRESHOLD:
                    created = self._create_anomaly(
                        db,
                        user=user,
                        anomaly_type="MULTIPLE_DEVICE_USAGE",
                        severity="HIGH",
                        score=72,
                        description=(
                            f"{len(distinct_devices)} distinct devices used within "
                            f"{MULTI_DEVICE_WINDOW_MINUTES} minutes by {user.email}."
                        ),
                        signal_data={"distinct_device_count": len(distinct_devices)},
                        detected_at=ts,
                        device_id=device_id,
                    )
                    if created:
                        triggered.append(created)

        db.commit()
        db.refresh(login_row)
        for item in triggered:
            db.refresh(item)
        return login_row, triggered

    def record_user_activity(
        self,
        db: Session,
        *,
        user_id: UUID,
        device_id: UUID | None,
        action: str,
        resource_code: str | None,
        outcome: str,
        ip_address: str | None,
        metadata: dict[str, Any] | None = None,
        created_at: datetime | None = None,
    ) -> tuple[UserActivity, list[Anomaly]]:
        user = db.get(User, user_id)
        if user is None:
            raise AppException(
                code="USER_NOT_FOUND",
                message="User not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        ts = _as_utc(created_at or utc_now())
        activity = UserActivity(
            user_id=user.id,
            device_id=device_id,
            action=action.strip(),
            resource_code=resource_code.strip() if resource_code else None,
            outcome=outcome.strip().upper(),
            ip_address=ip_address,
            activity_metadata=metadata or {},
            created_at=ts,
        )
        db.add(activity)
        db.flush()

        triggered: list[Anomaly] = []

        # Rule 5: New or untrusted device accessing a sensitive resource
        is_sensitive = False
        if activity.resource_code:
            res_row = db.scalar(select(Resource).where(Resource.code == activity.resource_code))
            if res_row is not None and res_row.sensitivity in (
                ResourceSensitivity.HIGH,
                ResourceSensitivity.CRITICAL,
            ):
                is_sensitive = True
            elif any(kw in activity.resource_code.lower() for kw in _SENSITIVE_KEYWORDS):
                is_sensitive = True

        if is_sensitive and device_id is not None:
            dev = db.get(Device, device_id)
            if dev is not None:
                device_age = ts - _as_utc(dev.created_at)
                is_new_device = device_age < timedelta(hours=NEW_DEVICE_WINDOW_HOURS)
                is_untrusted = dev.trust_status != DeviceTrustStatus.TRUSTED
                if is_new_device or is_untrusted:
                    sev = "CRITICAL" if is_untrusted else "HIGH"
                    score = 92 if is_untrusted else 82
                    created = self._create_anomaly(
                        db,
                        user=user,
                        anomaly_type="NEW_DEVICE_SENSITIVE_ACCESS",
                        severity=sev,
                        score=score,
                        description=(
                            f"Rapid access to sensitive resource '{activity.resource_code}' "
                            f"from {dev.trust_status.value} / newly enrolled device '{dev.name}'."
                        ),
                        signal_data={
                            "device_id": str(dev.id),
                            "device_name": dev.name,
                            "trust_status": dev.trust_status.value,
                            "is_new_device": is_new_device,
                            "resource_code": activity.resource_code,
                        },
                        detected_at=ts,
                        device_id=dev.id,
                    )
                    if created:
                        triggered.append(created)

        # Rule 6: Abnormal access frequency (>= 10 activities in 10 minutes)
        freq_cutoff = ts - timedelta(minutes=ABNORMAL_FREQUENCY_WINDOW_MINUTES)
        recent_count = int(
            db.scalar(
                select(func.count(UserActivity.id)).where(
                    UserActivity.user_id == user.id,
                    UserActivity.created_at >= freq_cutoff,
                )
            )
            or 0
        )
        if recent_count >= ABNORMAL_FREQUENCY_THRESHOLD:
            created = self._create_anomaly(
                db,
                user=user,
                anomaly_type="ABNORMAL_ACCESS_FREQUENCY",
                severity="HIGH",
                score=76,
                description=(
                    f"{recent_count} activities recorded within {ABNORMAL_FREQUENCY_WINDOW_MINUTES} "
                    f"minutes for {user.email} (threshold >= {ABNORMAL_FREQUENCY_THRESHOLD})."
                ),
                signal_data={
                    "activity_count": recent_count,
                    "window_minutes": ABNORMAL_FREQUENCY_WINDOW_MINUTES,
                },
                detected_at=ts,
                device_id=device_id,
            )
            if created:
                triggered.append(created)

        db.commit()
        db.refresh(activity)
        for item in triggered:
            db.refresh(item)
        return activity, triggered

    # ------------------------------------------------------------------
    # REST Query & Profile Methods
    # ------------------------------------------------------------------

    @staticmethod
    def _load_users(db: Session, user_ids: set[UUID]) -> dict[UUID, AnalyticsUserSummary]:
        if not user_ids:
            return {}
        return {
            u.id: AnalyticsUserSummary(
                id=u.id,
                email=u.email,
                full_name=u.full_name,
                department=u.department,
            )
            for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()
        }

    def _to_activity_response(
        self, row: UserActivity, user: AnalyticsUserSummary | None = None
    ) -> UserActivityResponse:
        return UserActivityResponse(
            id=row.id,
            user_id=row.user_id,
            device_id=row.device_id,
            action=row.action,
            resource_code=row.resource_code,
            outcome=row.outcome,
            ip_address=row.ip_address,
            metadata=row.activity_metadata or {},
            created_at=row.created_at,
            user=user,
        )

    def _to_anomaly_response(
        self, row: Anomaly, user: AnalyticsUserSummary | None = None
    ) -> AnomalyResponse:
        return AnomalyResponse(
            id=row.id,
            user_id=row.user_id,
            anomaly_type=row.anomaly_type,
            severity=row.severity,
            score=row.score,
            description=row.description,
            signal_data=row.signal_data or {},
            detected_at=row.detected_at,
            resolved_at=row.resolved_at,
            user=user,
        )

    def ingest_activity_api(
        self, db: Session, payload: ActivityIngestRequest, request_ip: str | None
    ) -> ActivityIngestResponse:
        activity, anomalies = self.record_user_activity(
            db,
            user_id=payload.user_id,
            device_id=payload.device_id,
            action=payload.action,
            resource_code=payload.resource_code,
            outcome=payload.outcome,
            ip_address=payload.ip_address or request_ip,
            metadata=payload.metadata,
            created_at=payload.created_at,
        )
        users = self._load_users(db, {activity.user_id})
        user_summary = users.get(activity.user_id)
        return ActivityIngestResponse(
            activity=self._to_activity_response(activity, user_summary),
            anomalies_triggered=[self._to_anomaly_response(a, user_summary) for a in anomalies],
        )

    def ingest_login_api(
        self, db: Session, payload: LoginHistoryIngestRequest, request_ip: str | None, ua: str | None
    ) -> LoginHistoryIngestResponse:
        login_row, anomalies = self.record_login_attempt(
            db,
            user_id=payload.user_id,
            email_attempted=payload.email_attempted,
            device_id=payload.device_id,
            success=payload.success,
            failure_reason=payload.failure_reason,
            ip_address=payload.ip_address or request_ip,
            user_agent=payload.user_agent or ua,
            created_at=payload.created_at,
        )
        users = self._load_users(db, {login_row.user_id}) if login_row.user_id else {}
        user_summary = users.get(login_row.user_id) if login_row.user_id else None
        return LoginHistoryIngestResponse(
            login=LoginHistoryResponse.model_validate(login_row),
            anomalies_triggered=[self._to_anomaly_response(a, user_summary) for a in anomalies],
        )

    def list_activities(
        self,
        db: Session,
        *,
        user_id: UUID | None = None,
        action: str | None = None,
        resource_code: str | None = None,
        outcome: str | None = None,
        search: str | None = None,
        from_date: datetime | None = None,
        to_date: datetime | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[UserActivityResponse]:
        stmt = select(UserActivity)
        if user_id is not None:
            stmt = stmt.where(UserActivity.user_id == user_id)
        if action and action.strip():
            stmt = stmt.where(func.lower(UserActivity.action) == action.strip().lower())
        if resource_code and resource_code.strip():
            stmt = stmt.where(func.lower(UserActivity.resource_code) == resource_code.strip().lower())
        if outcome and outcome.strip():
            stmt = stmt.where(func.upper(UserActivity.outcome) == outcome.strip().upper())
        if from_date is not None:
            stmt = stmt.where(UserActivity.created_at >= _as_utc(from_date))
        if to_date is not None:
            stmt = stmt.where(UserActivity.created_at <= _as_utc(to_date))
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            user_subq = select(User.id).where(
                or_(User.email.ilike(pattern), User.full_name.ilike(pattern))
            )
            stmt = stmt.where(
                or_(
                    UserActivity.action.ilike(pattern),
                    UserActivity.resource_code.ilike(pattern),
                    UserActivity.user_id.in_(user_subq),
                )
            )

        total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        rows = list(
            db.scalars(
                stmt.order_by(desc(UserActivity.created_at), asc(UserActivity.id))
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        users = self._load_users(db, {r.user_id for r in rows})
        return PaginatedResponse[UserActivityResponse](
            items=[self._to_activity_response(r, users.get(r.user_id)) for r in rows],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def list_login_history(
        self,
        db: Session,
        *,
        user_id: UUID | None = None,
        email: str | None = None,
        success: bool | None = None,
        ip_address: str | None = None,
        from_date: datetime | None = None,
        to_date: datetime | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[LoginHistoryResponse]:
        stmt = select(LoginHistory)
        if user_id is not None:
            stmt = stmt.where(LoginHistory.user_id == user_id)
        if email and email.strip():
            stmt = stmt.where(LoginHistory.email_attempted.ilike(f"%{email.strip()}%"))
        if success is not None:
            stmt = stmt.where(LoginHistory.success.is_(success))
        if ip_address and ip_address.strip():
            stmt = stmt.where(LoginHistory.ip_address == ip_address.strip())
        if from_date is not None:
            stmt = stmt.where(LoginHistory.created_at >= _as_utc(from_date))
        if to_date is not None:
            stmt = stmt.where(LoginHistory.created_at <= _as_utc(to_date))

        total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        rows = list(
            db.scalars(
                stmt.order_by(desc(LoginHistory.created_at), asc(LoginHistory.id))
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return PaginatedResponse[LoginHistoryResponse](
            items=[LoginHistoryResponse.model_validate(r) for r in rows],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def list_anomalies(
        self,
        db: Session,
        *,
        user_id: UUID | None = None,
        severity: str | None = None,
        anomaly_type: str | None = None,
        resolved: bool | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[AnomalyResponse]:
        stmt = select(Anomaly)
        if user_id is not None:
            stmt = stmt.where(Anomaly.user_id == user_id)
        if severity and severity.strip():
            stmt = stmt.where(func.upper(Anomaly.severity) == severity.strip().upper())
        if anomaly_type and anomaly_type.strip():
            stmt = stmt.where(func.upper(Anomaly.anomaly_type) == anomaly_type.strip().upper())
        if resolved is True:
            stmt = stmt.where(Anomaly.resolved_at.is_not(None))
        elif resolved is False:
            stmt = stmt.where(Anomaly.resolved_at.is_(None))
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            user_subq = select(User.id).where(
                or_(User.email.ilike(pattern), User.full_name.ilike(pattern))
            )
            stmt = stmt.where(
                or_(
                    Anomaly.anomaly_type.ilike(pattern),
                    Anomaly.description.ilike(pattern),
                    Anomaly.user_id.in_(user_subq),
                )
            )

        total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        rows = list(
            db.scalars(
                stmt.order_by(desc(Anomaly.detected_at), asc(Anomaly.id))
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        users = self._load_users(db, {r.user_id for r in rows})
        return PaginatedResponse[AnomalyResponse](
            items=[self._to_anomaly_response(r, users.get(r.user_id)) for r in rows],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def resolve_anomaly(self, db: Session, anomaly_id: UUID, *, actor_id: UUID) -> AnomalyResponse:
        row = db.get(Anomaly, anomaly_id)
        if row is None:
            raise AppException(
                code="ANOMALY_NOT_FOUND",
                message="Behaviour anomaly not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        row.resolved_at = utc_now()
        db.commit()
        db.refresh(row)

        if self._monitoring is not None:
            self._monitoring.record_audit_log(
                db,
                actor_id=actor_id,
                action="uba_anomaly_resolved",
                target_type="anomaly",
                target_id=str(row.id),
                metadata={"anomaly_type": row.anomaly_type, "severity": row.severity},
            )
        users = self._load_users(db, {row.user_id})
        return self._to_anomaly_response(row, users.get(row.user_id))

    def get_user_profile(self, db: Session, user_id: UUID) -> UserBehaviourProfileResponse:
        user = db.get(User, user_id)
        if user is None:
            raise AppException(
                code="USER_NOT_FOUND",
                message="User not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        logins = list(
            db.scalars(
                select(LoginHistory)
                .where(LoginHistory.user_id == user.id)
                .order_by(desc(LoginHistory.created_at))
                .limit(50)
            ).all()
        )
        activities = list(
            db.scalars(
                select(UserActivity)
                .where(UserActivity.user_id == user.id)
                .order_by(desc(UserActivity.created_at))
                .limit(50)
            ).all()
        )
        anomalies = list(
            db.scalars(
                select(Anomaly)
                .where(Anomaly.user_id == user.id)
                .order_by(desc(Anomaly.detected_at))
                .limit(25)
            ).all()
        )
        device_count = int(
            db.scalar(select(func.count(Device.id)).where(Device.user_id == user.id)) or 0
        )

        success_hours = sorted({_as_utc(r.created_at).hour for r in logins if r.success})
        typical_hours = (
            f"{min(success_hours):02d}:00-{max(success_hours):02d}:59 UTC"
            if success_hours
            else f"{DEFAULT_WORK_START_UTC:02d}:00-{DEFAULT_WORK_END_UTC:02d}:00 UTC (default)"
        )
        known_subnets = sorted(
            {sub for r in logins if r.success and (sub := _ip_subnet_key(r.ip_address)) is not None}
        )
        user_summary = AnalyticsUserSummary(
            id=user.id, email=user.email, full_name=user.full_name, department=user.department
        )
        active_count = sum(1 for a in anomalies if a.resolved_at is None)

        return UserBehaviourProfileResponse(
            user=user_summary,
            baseline=BehaviourBaseline(
                typical_hours_utc=typical_hours,
                known_subnets=known_subnets,
                known_device_count=device_count,
                total_logins=len(logins),
                failed_logins=sum(1 for r in logins if not r.success),
                total_activities=len(activities),
            ),
            active_anomalies_count=active_count,
            recent_anomalies=[self._to_anomaly_response(a, user_summary) for a in anomalies],
            recent_logins=[LoginHistoryResponse.model_validate(r) for r in logins[:15]],
            recent_activities=[self._to_activity_response(r, user_summary) for r in activities[:15]],
        )

    def get_trends(self, db: Session, *, window: str = "7d") -> AnalyticsTrendsResponse:
        now = utc_now()
        if window == "24h":
            days = 1
        elif window == "30d":
            days = 30
        else:
            window = "7d"
            days = 7

        cutoff = now - timedelta(days=days)
        logins = list(
            db.scalars(select(LoginHistory).where(LoginHistory.created_at >= cutoff)).all()
        )
        activities = list(
            db.scalars(select(UserActivity).where(UserActivity.created_at >= cutoff)).all()
        )
        all_anomalies = list(db.scalars(select(Anomaly)).all())
        window_anomalies = [a for a in all_anomalies if _as_utc(a.detected_at) >= cutoff]
        monitored_users = int(db.scalar(select(func.count(User.id))) or 0)

        # Build time-bucketed login & anomaly trend series
        bucket_map: dict[str, dict[str, int]] = {}
        if window == "24h":
            for h in range(0, 24, 3):
                bucket_map[f"{h:02d}:00"] = {"normal": 0, "unusual": 0, "anomalies": 0}
            for row in logins:
                b_hour = (_as_utc(row.created_at).hour // 3) * 3
                key = f"{b_hour:02d}:00"
                bucket_map[key]["normal" if row.success else "unusual"] += 1
            for a in window_anomalies:
                b_hour = (_as_utc(a.detected_at).hour // 3) * 3
                bucket_map[f"{b_hour:02d}:00"]["anomalies"] += 1
        else:
            for offset in range(days - 1, -1, -1):
                day_label = (now - timedelta(days=offset)).strftime("%d %b")
                bucket_map[day_label] = {"normal": 0, "unusual": 0, "anomalies": 0}
            for row in logins:
                label = _as_utc(row.created_at).strftime("%d %b")
                if label in bucket_map:
                    bucket_map[label]["normal" if row.success else "unusual"] += 1
            for a in window_anomalies:
                label = _as_utc(a.detected_at).strftime("%d %b")
                if label in bucket_map:
                    bucket_map[label]["anomalies"] += 1

        # 24-hour UTC distribution (2-hour buckets)
        hourly_map: dict[str, dict[str, int]] = {
            f"{h:02d}h": {"normal": 0, "unusual": 0} for h in range(0, 24, 2)
        }
        for row in logins:
            h_key = f"{(_as_utc(row.created_at).hour // 2) * 2:02d}h"
            hourly_map[h_key]["normal" if row.success else "unusual"] += 1

        # Activity categories & anomaly type frequencies
        act_counts: dict[str, int] = {}
        for act in activities:
            act_counts[act.action] = act_counts.get(act.action, 0) + 1

        type_counts: dict[str, int] = {}
        for a in all_anomalies:
            type_counts[a.anomaly_type] = type_counts.get(a.anomaly_type, 0) + 1

        return AnalyticsTrendsResponse(
            window=window,
            monitored_users_count=monitored_users,
            total_anomalies=len(all_anomalies),
            active_anomalies=sum(1 for a in all_anomalies if a.resolved_at is None),
            critical_or_high_anomalies=sum(
                1 for a in all_anomalies if a.resolved_at is None and a.severity in ("HIGH", "CRITICAL")
            ),
            login_trends=[
                TrendBucket(
                    label=k,
                    normal_logins=v["normal"],
                    unusual_logins=v["unusual"],
                    anomalies=v["anomalies"],
                )
                for k, v in bucket_map.items()
            ],
            hourly_activity=[
                HourlyBucket(hour=k, normal=v["normal"], unusual=v["unusual"])
                for k, v in hourly_map.items()
            ],
            activity_categories=[
                CategoryCount(category=k, count=v)
                for k, v in sorted(act_counts.items(), key=lambda x: x[1], reverse=True)
            ],
            anomaly_type_counts=[
                CategoryCount(category=k, count=v)
                for k, v in sorted(type_counts.items(), key=lambda x: x[1], reverse=True)
            ],
        )


analytics_service = UserBehaviourAnalyticsService()
