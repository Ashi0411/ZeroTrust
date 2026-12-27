"""Main Dashboard summary aggregation service (`/api/dashboard/stats`)."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session

from app.core.enums import (
    AlertSource,
    AlertStatus,
    DeviceTrustStatus,
    RiskLevel,
    UserStatus,
)
from app.database.base import utc_now
from app.models.analytics import Anomaly, LoginHistory
from app.models.auth import UserSession
from app.models.device import Device
from app.models.monitoring import SecurityAlert, SecurityEvent
from app.models.policy import AccessRequest
from app.models.risk import RiskAssessment
from app.models.user import User
from app.schemas.dashboard import (
    DashboardActivityPoint,
    DashboardAlertSourceCount,
    DashboardDeviceTrustBand,
    DashboardRecentEvent,
    DashboardRiskBand,
    DashboardStatsResponse,
    DashboardSummaryKPIs,
    DashboardWatchedDevice,
)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


class DashboardService:
    """Aggregates real cross-module metrics from PostgreSQL for the SOC Dashboard."""

    def get_stats(self, db: Session) -> DashboardStatsResponse:
        now = utc_now()

        # Users
        total_users = int(db.scalar(select(func.count(User.id))) or 0)
        active_users = int(
            db.scalar(select(func.count(User.id)).where(User.status == UserStatus.ACTIVE)) or 0
        )

        # Devices
        devices = list(db.scalars(select(Device)).all())
        registered_devices = len(devices)
        device_counts = {s: 0 for s in DeviceTrustStatus}
        for dev in devices:
            device_counts[dev.trust_status] = device_counts.get(dev.trust_status, 0) + 1
        trusted_devices = device_counts[DeviceTrustStatus.TRUSTED]
        trusted_pct = round((trusted_devices / registered_devices) * 100) if registered_devices > 0 else 0

        # Active sessions
        active_sessions = int(
            db.scalar(
                select(func.count(UserSession.id)).where(
                    UserSession.revoked_at.is_(None),
                    UserSession.expires_at > now,
                )
            )
            or 0
        )

        # Risk assessments
        assessments = list(db.scalars(select(RiskAssessment)).all())
        risk_counts = {level: 0 for level in RiskLevel}
        for a in assessments:
            risk_counts[a.risk_level] = risk_counts.get(a.risk_level, 0) + 1
        avg_risk = round(sum(a.score for a in assessments) / len(assessments), 1) if assessments else 0.0

        # Events & Alerts & Anomalies
        high_risk_events = int(
            db.scalar(
                select(func.count(SecurityEvent.id)).where(
                    SecurityEvent.severity.in_(["HIGH", "CRITICAL"])
                )
            )
            or 0
        )
        alerts = list(db.scalars(select(SecurityAlert)).all())
        open_alerts = sum(1 for a in alerts if a.status == AlertStatus.OPEN)
        critical_alerts = sum(
            1 for a in alerts if a.status != AlertStatus.RESOLVED and a.severity == "CRITICAL"
        )
        source_counts = {s: 0 for s in AlertSource}
        for a in alerts:
            source_counts[a.source] = source_counts.get(a.source, 0) + 1

        active_anomalies = int(
            db.scalar(select(func.count(Anomaly.id)).where(Anomaly.resolved_at.is_(None))) or 0
        )

        # Activity time-series (24h, 7d, 30d)
        activity_series = self._build_activity_series(db, now=now, alerts=alerts)

        # Recent security events (top 10)
        recent_event_rows = list(
            db.scalars(select(SecurityEvent).order_by(desc(SecurityEvent.created_at)).limit(10)).all()
        )
        # Watched devices (top 5 lowest trust score / most urgent)
        watched_device_rows = list(
            db.scalars(
                select(Device).order_by(asc(Device.trust_score), desc(Device.last_seen_at)).limit(5)
            ).all()
        )

        user_ids = {e.user_id for e in recent_event_rows if e.user_id is not None} | {
            d.user_id for d in watched_device_rows
        }
        email_by_user = (
            {
                u.id: u.email
                for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()
            }
            if user_ids
            else {}
        )

        return DashboardStatsResponse(
            generated_at=now,
            summary=DashboardSummaryKPIs(
                total_users=total_users,
                active_users=active_users,
                registered_devices=registered_devices,
                trusted_devices=trusted_devices,
                trusted_device_percent=trusted_pct,
                active_sessions=active_sessions,
                high_risk_events=high_risk_events,
                open_alerts=open_alerts,
                critical_alerts=critical_alerts,
                active_anomalies=active_anomalies,
                average_risk_score=avg_risk,
            ),
            activity=activity_series,
            risk_distribution=[
                DashboardRiskBand(level=lvl, count=risk_counts[lvl])
                for lvl in (RiskLevel.LOW, RiskLevel.MEDIUM, RiskLevel.HIGH, RiskLevel.CRITICAL)
            ],
            device_trust=[
                DashboardDeviceTrustBand(
                    status=st,
                    count=device_counts[st],
                    percent=(
                        round((device_counts[st] / registered_devices) * 100)
                        if registered_devices > 0
                        else 0
                    ),
                )
                for st in (
                    DeviceTrustStatus.TRUSTED,
                    DeviceTrustStatus.PENDING,
                    DeviceTrustStatus.UNTRUSTED,
                    DeviceTrustStatus.REVOKED,
                )
            ],
            alerts_by_source=[
                DashboardAlertSourceCount(source=src, count=source_counts[src])
                for src in (AlertSource.RISK, AlertSource.UBA, AlertSource.PDP, AlertSource.AUTH)
            ],
            recent_events=[
                DashboardRecentEvent(
                    id=e.id,
                    event_type=e.event_type,
                    severity=e.severity,
                    decision=e.decision,
                    summary=e.summary,
                    user_email=email_by_user.get(e.user_id) if e.user_id else None,
                    created_at=e.created_at,
                )
                for e in recent_event_rows
            ],
            watched_devices=[
                DashboardWatchedDevice(
                    id=d.id,
                    name=d.name,
                    os_family=d.os_family,
                    owner_email=email_by_user.get(d.user_id),
                    trust_score=d.trust_score,
                    trust_status=d.trust_status,
                )
                for d in watched_device_rows
            ],
        )

    @staticmethod
    def _build_activity_series(
        db: Session,
        *,
        now: datetime,
        alerts: list[SecurityAlert],
    ) -> dict[str, list[DashboardActivityPoint]]:
        cutoff_30d = now - timedelta(days=30)
        logins = list(
            db.scalars(select(LoginHistory).where(LoginHistory.created_at >= cutoff_30d)).all()
        )
        decisions = list(
            db.scalars(select(AccessRequest).where(AccessRequest.created_at >= cutoff_30d)).all()
        )
        decision_events = list(
            db.scalars(
                select(SecurityEvent).where(
                    SecurityEvent.created_at >= cutoff_30d,
                    SecurityEvent.decision.is_not(None),
                )
            ).all()
        )

        # Combine explicit AccessRequest rows + PDP decision SecurityEvents
        decision_times = [_as_utc(r.created_at) for r in decisions] + [
            _as_utc(e.created_at) for e in decision_events
        ]
        login_times = [_as_utc(r.created_at) for r in logins]
        alert_times = [_as_utc(a.created_at) for a in alerts if _as_utc(a.created_at) >= cutoff_30d]

        # 24h (3-hour buckets)
        cutoff_24h = now - timedelta(hours=24)
        b24 = {f"{h:02d}:00": {"a": 0, "d": 0, "al": 0} for h in range(0, 24, 3)}
        for t in login_times:
            if t >= cutoff_24h:
                b24[f"{(t.hour // 3) * 3:02d}:00"]["a"] += 1
        for t in decision_times:
            if t >= cutoff_24h:
                b24[f"{(t.hour // 3) * 3:02d}:00"]["d"] += 1
        for t in alert_times:
            if t >= cutoff_24h:
                b24[f"{(t.hour // 3) * 3:02d}:00"]["al"] += 1

        # 7d (daily buckets)
        cutoff_7d = now - timedelta(days=7)
        b7 = {
            (now - timedelta(days=offset)).strftime("%d %b"): {"a": 0, "d": 0, "al": 0}
            for offset in range(6, -1, -1)
        }
        for t in login_times:
            if t >= cutoff_7d and (lbl := t.strftime("%d %b")) in b7:
                b7[lbl]["a"] += 1
        for t in decision_times:
            if t >= cutoff_7d and (lbl := t.strftime("%d %b")) in b7:
                b7[lbl]["d"] += 1
        for t in alert_times:
            if t >= cutoff_7d and (lbl := t.strftime("%d %b")) in b7:
                b7[lbl]["al"] += 1

        # 30d (5 six-day buckets)
        b30: dict[str, dict[str, int]] = {}
        anchors = [now - timedelta(days=offset) for offset in (24, 18, 12, 6, 0)]
        for anchor in anchors:
            b30[anchor.strftime("%d %b")] = {"a": 0, "d": 0, "al": 0}

        def _bucket_30d(ts: datetime) -> str:
            for anchor in anchors:
                if ts <= anchor + timedelta(days=1):
                    return anchor.strftime("%d %b")
            return anchors[-1].strftime("%d %b")

        for t in login_times:
            b30[_bucket_30d(t)]["a"] += 1
        for t in decision_times:
            b30[_bucket_30d(t)]["d"] += 1
        for t in alert_times:
            b30[_bucket_30d(t)]["al"] += 1

        def _pack(src: dict[str, dict[str, int]]) -> list[DashboardActivityPoint]:
            return [
                DashboardActivityPoint(
                    label=k,
                    authentications=v["a"],
                    decisions=v["d"],
                    alerts=v["al"],
                )
                for k, v in src.items()
            ]

        return {"24h": _pack(b24), "7d": _pack(b7), "30d": _pack(b30)}


dashboard_service = DashboardService()
