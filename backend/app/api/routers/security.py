"""Security Monitoring, Unified Alerts, and Append-Only Audit Logs router (`/api/security`).

Audit Immutability Rule: `audit_logs` exposes read-only GET endpoints only.
No PUT, PATCH, or DELETE endpoints are mounted for `/api/security/audit-logs`.
"""

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_db, require_roles
from app.core.enums import AccessDecision, AlertSource, AlertStatus
from app.schemas.common import PaginatedResponse
from app.schemas.monitoring import (
    AlertActionRequest,
    AuditLogResponse,
    SecurityAlertResponse,
    SecurityEventIngestRequest,
    SecurityEventIngestResponse,
    SecurityEventResponse,
)
from app.services.monitoring_service import monitoring_service

router = APIRouter(prefix="/security", tags=["Security Monitoring"])

_ADMIN_ANALYST_ROLES = ("Admin", "Security Analyst")


def _extract_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return None


@router.post(
    "/events/ingest",
    response_model=SecurityEventIngestResponse,
    status_code=status.HTTP_201_CREATED,
)
def ingest_security_event(
    payload: SecurityEventIngestRequest,
    request: Request,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> SecurityEventIngestResponse:
    """Ingest a PDP access decision or IAM/policy change event with audit & alert creation."""
    return monitoring_service.ingest_event_api(
        db,
        payload=payload,
        actor_id=current_user.user.id,
        ip_address=_extract_ip(request),
    )


@router.get("/events", response_model=PaginatedResponse[SecurityEventResponse])
def list_security_events(
    event_type: str | None = Query(default=None, max_length=80),
    severity: str | None = Query(default=None, max_length=20),
    decision: AccessDecision | None = Query(default=None),
    user_id: UUID | None = Query(default=None),
    search: str | None = Query(default=None, max_length=150),
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[SecurityEventResponse]:
    """List recorded security events with filtering and pagination."""
    return monitoring_service.list_events(
        db,
        event_type=event_type,
        severity=severity,
        decision=decision,
        user_id=user_id,
        search=search,
        from_date=from_date,
        to_date=to_date,
        page=page,
        page_size=page_size,
    )


@router.get("/events/{event_id}", response_model=SecurityEventResponse)
def get_security_event(
    event_id: UUID,
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> SecurityEventResponse:
    """Retrieve details for a single security event."""
    return monitoring_service.get_event(db, event_id)


@router.get("/alerts", response_model=PaginatedResponse[SecurityAlertResponse])
def list_security_alerts(
    source: AlertSource | None = Query(default=None),
    severity: str | None = Query(default=None, max_length=20),
    alert_status: AlertStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=150),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[SecurityAlertResponse]:
    """List unified security alerts across RISK, UBA, PDP, and AUTH sources."""
    return monitoring_service.list_alerts(
        db,
        source=source,
        severity=severity,
        alert_status=alert_status,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.post("/alerts/{alert_id}/acknowledge", response_model=SecurityAlertResponse)
def acknowledge_security_alert(
    alert_id: UUID,
    payload: AlertActionRequest | None = None,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> SecurityAlertResponse:
    """Acknowledge a security alert (`OPEN` -> `ACKNOWLEDGED`) and log to `audit_logs`."""
    return monitoring_service.acknowledge_alert(
        db,
        alert_id=alert_id,
        actor_id=current_user.user.id,
        note=payload.note if payload else None,
    )


@router.post("/alerts/{alert_id}/resolve", response_model=SecurityAlertResponse)
def resolve_security_alert(
    alert_id: UUID,
    payload: AlertActionRequest | None = None,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> SecurityAlertResponse:
    """Resolve a security alert (`RESOLVED`) and log to `audit_logs`."""
    return monitoring_service.resolve_alert(
        db,
        alert_id=alert_id,
        actor_id=current_user.user.id,
        note=payload.note if payload else None,
    )


@router.get("/audit-logs", response_model=PaginatedResponse[AuditLogResponse])
def list_audit_logs(
    actor_user_id: UUID | None = Query(default=None),
    action: str | None = Query(default=None, max_length=120),
    target_type: str | None = Query(default=None, max_length=80),
    search: str | None = Query(default=None, max_length=150),
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AuditLogResponse]:
    """Read-only view of the immutable append-only audit trail."""
    return monitoring_service.list_audit_logs(
        db,
        actor_user_id=actor_user_id,
        action=action,
        target_type=target_type,
        search=search,
        from_date=from_date,
        to_date=to_date,
        page=page,
        page_size=page_size,
    )
