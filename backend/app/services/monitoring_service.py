"""Security Monitoring, Unified Alert Management, and Append-Only Audit Logging service.

Implements `SecurityMonitoringServiceProtocol` from `app/services/integrations.py` so
Minal's PDP/PEP and IAM modules can emit access decisions, policy changes, security
alerts, and immutable audit logs directly in-process.
"""

import logging
import math
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import status
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.enums import AccessDecision, AlertSource, AlertStatus
from app.core.exceptions import AppException
from app.database.base import utc_now
from app.models.monitoring import AuditLog, SecurityAlert, SecurityEvent
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.monitoring import (
    AuditLogResponse,
    MonitoringUserSummary,
    SecurityAlertResponse,
    SecurityEventIngestRequest,
    SecurityEventIngestResponse,
    SecurityEventResponse,
)

logger = logging.getLogger("zerotrust.monitoring")


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _coerce_decision(raw: Any) -> AccessDecision | None:
    if raw is None:
        return None
    if isinstance(raw, AccessDecision):
        return raw
    return AccessDecision(str(raw).upper())


def _coerce_source(raw: Any, default: AlertSource = AlertSource.PDP) -> AlertSource:
    if raw is None:
        return default
    if isinstance(raw, AlertSource):
        return raw
    return AlertSource(str(raw).upper())


class SecurityMonitoringService:
    """Centralized event ingestion, unified alert lifecycle, and append-only audit store."""

    # ------------------------------------------------------------------
    # Typed in-process PDP / IAM contract (`SecurityMonitoringServiceProtocol`)
    # ------------------------------------------------------------------

    def record_access_decision(
        self,
        db: Session,
        event_payload: dict[str, Any],
    ) -> None:
        """Record a PDP access decision or policy change, append audit log, and auto-alert."""
        self._ingest_event_internal(db, event_payload=event_payload, actor_id=event_payload.get("actor_id"))

    def record_audit_log(
        self,
        db: Session,
        actor_id: UUID | None,
        action: str,
        target_type: str,
        target_id: str | None,
        metadata: dict[str, Any] | None = None,
        alert_source: AlertSource | None = None,
        ip_address: str | None = None,
    ) -> None:
        """Append an immutable entry to `audit_logs` (no update/delete operations exist)."""
        audit = AuditLog(
            actor_user_id=actor_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            ip_address=ip_address,
            audit_metadata=metadata or {},
            created_at=utc_now(),
        )
        db.add(audit)

        if alert_source is not None:
            sev = str((metadata or {}).get("severity", "MEDIUM")).upper()
            if sev in ("HIGH", "CRITICAL"):
                db.add(
                    SecurityAlert(
                        source=alert_source,
                        severity=sev,
                        status=AlertStatus.OPEN,
                        title=f"{alert_source.value} alert: {action}",
                        description=str((metadata or {}).get("summary") or f"Action '{action}' triggered."),
                        user_id=actor_id,
                    )
                )

        db.commit()

    def _ingest_event_internal(
        self,
        db: Session,
        *,
        event_payload: dict[str, Any],
        actor_id: UUID | None = None,
        ip_address: str | None = None,
    ) -> tuple[SecurityEvent, AuditLog, SecurityAlert | None]:
        ts = _as_utc(event_payload.get("created_at") or utc_now())
        decision = _coerce_decision(event_payload.get("decision"))
        default_sev = "HIGH" if decision == AccessDecision.DENY else "MEDIUM"
        severity = str(event_payload.get("severity") or default_sev).upper()
        event_type = str(event_payload.get("event_type") or "ACCESS_DECISION")
        source = _coerce_source(event_payload.get("source"), default=AlertSource.PDP)
        fallback_summary = f"{event_type} ({decision.value if decision else severity})"
        summary = str(event_payload.get("summary") or fallback_summary)
        details = dict(event_payload.get("details") or {})
        user_id = event_payload.get("user_id")
        device_id = event_payload.get("device_id")
        resource_id = event_payload.get("resource_id")

        event = SecurityEvent(
            event_type=event_type,
            severity=severity,
            user_id=user_id,
            device_id=device_id,
            resource_id=resource_id,
            decision=decision,
            summary=summary,
            details=details,
            created_at=ts,
        )
        db.add(event)
        db.flush()

        audit_action = (
            f"pdp_decision_{decision.value.lower()}"
            if decision is not None
            else event_type.lower()
        )
        audit = AuditLog(
            actor_user_id=actor_id or user_id,
            action=audit_action,
            target_type="resource" if resource_id else "security_event",
            target_id=str(resource_id or event.id),
            ip_address=ip_address or details.get("ip_address"),
            audit_metadata={
                "event_id": str(event.id),
                "event_type": event_type,
                "severity": severity,
                "decision": decision.value if decision else None,
            },
            created_at=ts,
        )
        db.add(audit)
        db.flush()

        explicit_alert = event_payload.get("create_alert")
        should_alert = (
            bool(explicit_alert)
            if explicit_alert is not None
            else (decision == AccessDecision.DENY or severity in ("HIGH", "CRITICAL"))
        )
        alert: SecurityAlert | None = None
        if should_alert:
            alert = SecurityAlert(
                source=source,
                severity=severity,
                status=AlertStatus.OPEN,
                title=f"{source.value} {severity}: {summary[:160]}",
                description=summary,
                user_id=user_id,
                related_event_id=event.id,
                created_at=ts,
            )
            db.add(alert)
            db.flush()

        db.commit()
        db.refresh(event)
        db.refresh(audit)
        if alert is not None:
            db.refresh(alert)

        logger.info(
            "security_event_ingested",
            extra={
                "extra_fields": {
                    "event_id": str(event.id),
                    "event_type": event_type,
                    "severity": severity,
                    "decision": decision.value if decision else None,
                    "alert_created": alert is not None,
                }
            },
        )
        return event, audit, alert

    # ------------------------------------------------------------------
    # Hydration Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _load_users(db: Session, user_ids: set[UUID]) -> dict[UUID, MonitoringUserSummary]:
        if not user_ids:
            return {}
        return {
            u.id: MonitoringUserSummary(
                id=u.id, email=u.email, full_name=u.full_name, department=u.department
            )
            for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()
        }

    @staticmethod
    def _to_event_response(
        row: SecurityEvent, user: MonitoringUserSummary | None = None
    ) -> SecurityEventResponse:
        return SecurityEventResponse(
            id=row.id,
            event_type=row.event_type,
            severity=row.severity,
            user_id=row.user_id,
            device_id=row.device_id,
            resource_id=row.resource_id,
            decision=row.decision,
            summary=row.summary,
            details=row.details or {},
            created_at=row.created_at,
            user=user,
        )

    @staticmethod
    def _to_alert_response(
        row: SecurityAlert, user: MonitoringUserSummary | None = None
    ) -> SecurityAlertResponse:
        return SecurityAlertResponse(
            id=row.id,
            source=row.source,
            severity=row.severity,
            status=row.status,
            title=row.title,
            description=row.description,
            user_id=row.user_id,
            related_event_id=row.related_event_id,
            related_assessment_id=row.related_assessment_id,
            acknowledged_by=row.acknowledged_by,
            resolved_at=row.resolved_at,
            created_at=row.created_at,
            user=user,
        )

    @staticmethod
    def _to_audit_response(
        row: AuditLog, actor: MonitoringUserSummary | None = None
    ) -> AuditLogResponse:
        return AuditLogResponse(
            id=row.id,
            actor_user_id=row.actor_user_id,
            action=row.action,
            target_type=row.target_type,
            target_id=row.target_id,
            ip_address=row.ip_address,
            metadata=row.audit_metadata or {},
            created_at=row.created_at,
            actor=actor,
        )

    # ------------------------------------------------------------------
    # REST API Methods
    # ------------------------------------------------------------------

    def ingest_event_api(
        self,
        db: Session,
        *,
        payload: SecurityEventIngestRequest,
        actor_id: UUID,
        ip_address: str | None,
    ) -> SecurityEventIngestResponse:
        event, audit, alert = self._ingest_event_internal(
            db,
            event_payload=payload.model_dump(),
            actor_id=actor_id,
            ip_address=ip_address,
        )
        users = self._load_users(db, {event.user_id}) if event.user_id else {}
        return SecurityEventIngestResponse(
            event=self._to_event_response(event, users.get(event.user_id) if event.user_id else None),
            audit_log_id=audit.id,
            alert_created=alert is not None,
            alert_id=alert.id if alert is not None else None,
        )

    def list_events(
        self,
        db: Session,
        *,
        event_type: str | None = None,
        severity: str | None = None,
        decision: AccessDecision | None = None,
        user_id: UUID | None = None,
        search: str | None = None,
        from_date: datetime | None = None,
        to_date: datetime | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[SecurityEventResponse]:
        stmt = select(SecurityEvent)
        if event_type and event_type.strip():
            stmt = stmt.where(func.upper(SecurityEvent.event_type) == event_type.strip().upper())
        if severity and severity.strip():
            stmt = stmt.where(func.upper(SecurityEvent.severity) == severity.strip().upper())
        if decision is not None:
            stmt = stmt.where(SecurityEvent.decision == decision)
        if user_id is not None:
            stmt = stmt.where(SecurityEvent.user_id == user_id)
        if from_date is not None:
            stmt = stmt.where(SecurityEvent.created_at >= _as_utc(from_date))
        if to_date is not None:
            stmt = stmt.where(SecurityEvent.created_at <= _as_utc(to_date))
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(SecurityEvent.summary.ilike(pattern), SecurityEvent.event_type.ilike(pattern))
            )

        total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        rows = list(
            db.scalars(
                stmt.order_by(desc(SecurityEvent.created_at), asc(SecurityEvent.id))
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        users = self._load_users(db, {r.user_id for r in rows if r.user_id is not None})
        return PaginatedResponse[SecurityEventResponse](
            items=[self._to_event_response(r, users.get(r.user_id) if r.user_id else None) for r in rows],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def get_event(self, db: Session, event_id: UUID) -> SecurityEventResponse:
        row = db.get(SecurityEvent, event_id)
        if row is None:
            raise AppException(
                code="EVENT_NOT_FOUND",
                message="Security event not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        users = self._load_users(db, {row.user_id}) if row.user_id else {}
        return self._to_event_response(row, users.get(row.user_id) if row.user_id else None)

    def list_alerts(
        self,
        db: Session,
        *,
        source: AlertSource | None = None,
        severity: str | None = None,
        alert_status: AlertStatus | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[SecurityAlertResponse]:
        stmt = select(SecurityAlert)
        if source is not None:
            stmt = stmt.where(SecurityAlert.source == source)
        if severity and severity.strip():
            stmt = stmt.where(func.upper(SecurityAlert.severity) == severity.strip().upper())
        if alert_status is not None:
            stmt = stmt.where(SecurityAlert.status == alert_status)
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(SecurityAlert.title.ilike(pattern), SecurityAlert.description.ilike(pattern))
            )

        total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        rows = list(
            db.scalars(
                stmt.order_by(desc(SecurityAlert.created_at), asc(SecurityAlert.id))
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        users = self._load_users(db, {r.user_id for r in rows if r.user_id is not None})
        return PaginatedResponse[SecurityAlertResponse](
            items=[self._to_alert_response(r, users.get(r.user_id) if r.user_id else None) for r in rows],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def acknowledge_alert(
        self, db: Session, *, alert_id: UUID, actor_id: UUID, note: str | None = None
    ) -> SecurityAlertResponse:
        alert = db.get(SecurityAlert, alert_id)
        if alert is None:
            raise AppException(
                code="ALERT_NOT_FOUND",
                message="Security alert not found.",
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
        db.add(
            AuditLog(
                actor_user_id=actor_id,
                action="security_alert_acknowledged",
                target_type="security_alert",
                target_id=str(alert.id),
                audit_metadata={"source": alert.source.value, "note": note},
            )
        )
        db.commit()
        db.refresh(alert)
        users = self._load_users(db, {alert.user_id}) if alert.user_id else {}
        return self._to_alert_response(alert, users.get(alert.user_id) if alert.user_id else None)

    def resolve_alert(
        self, db: Session, *, alert_id: UUID, actor_id: UUID, note: str | None = None
    ) -> SecurityAlertResponse:
        alert = db.get(SecurityAlert, alert_id)
        if alert is None:
            raise AppException(
                code="ALERT_NOT_FOUND",
                message="Security alert not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        alert.status = AlertStatus.RESOLVED
        if alert.acknowledged_by is None:
            alert.acknowledged_by = actor_id
        alert.resolved_at = utc_now()
        db.add(
            AuditLog(
                actor_user_id=actor_id,
                action="security_alert_resolved",
                target_type="security_alert",
                target_id=str(alert.id),
                audit_metadata={"source": alert.source.value, "note": note},
            )
        )
        db.commit()
        db.refresh(alert)
        users = self._load_users(db, {alert.user_id}) if alert.user_id else {}
        return self._to_alert_response(alert, users.get(alert.user_id) if alert.user_id else None)

    def list_audit_logs(
        self,
        db: Session,
        *,
        actor_user_id: UUID | None = None,
        action: str | None = None,
        target_type: str | None = None,
        search: str | None = None,
        from_date: datetime | None = None,
        to_date: datetime | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[AuditLogResponse]:
        stmt = select(AuditLog)
        if actor_user_id is not None:
            stmt = stmt.where(AuditLog.actor_user_id == actor_user_id)
        if action and action.strip():
            stmt = stmt.where(AuditLog.action.ilike(f"%{action.strip()}%"))
        if target_type and target_type.strip():
            stmt = stmt.where(func.lower(AuditLog.target_type) == target_type.strip().lower())
        if from_date is not None:
            stmt = stmt.where(AuditLog.created_at >= _as_utc(from_date))
        if to_date is not None:
            stmt = stmt.where(AuditLog.created_at <= _as_utc(to_date))
        if search and search.strip():
            pattern = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    AuditLog.action.ilike(pattern),
                    AuditLog.target_type.ilike(pattern),
                    AuditLog.target_id.ilike(pattern),
                )
            )

        total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        rows = list(
            db.scalars(
                stmt.order_by(desc(AuditLog.created_at), asc(AuditLog.id))
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        actors = self._load_users(db, {r.actor_user_id for r in rows if r.actor_user_id is not None})
        return PaginatedResponse[AuditLogResponse](
            items=[
                self._to_audit_response(r, actors.get(r.actor_user_id) if r.actor_user_id else None)
                for r in rows
            ],
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )


monitoring_service = SecurityMonitoringService()
