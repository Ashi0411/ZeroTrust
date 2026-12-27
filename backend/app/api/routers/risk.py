"""Risk Assessment Engine router (`/api/risk`)."""

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_db, require_roles
from app.core.enums import AccessDecision, AlertStatus, RiskLevel
from app.schemas.common import PaginatedResponse
from app.schemas.risk import (
    RiskAlertResponse,
    RiskAssessmentResponse,
    RiskEvaluateRequest,
    RiskEvaluateResponse,
    RiskSortField,
    RiskStatsResponse,
)
from app.schemas.user import SortOrder
from app.services.risk_service import risk_service

router = APIRouter(prefix="/risk", tags=["Risk Assessment Engine"])

_ADMIN_ANALYST_ROLES = ("Admin", "Security Analyst")


def _extract_client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return None


@router.post("/evaluate", response_model=RiskEvaluateResponse, status_code=status.HTTP_201_CREATED)
def evaluate_risk(
    payload: RiskEvaluateRequest,
    request: Request,
    x_device_id: str | None = Header(default=None, alias="X-Device-Id"),
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> RiskEvaluateResponse:
    """Evaluate contextual risk server-side (rejects client-submitted scores/trust states)."""
    return risk_service.evaluate_from_api(
        db,
        payload=payload,
        default_user_id=current_user.user.id,
        header_device_uuid=x_device_id,
        request_ip=_extract_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )


@router.get("/stats", response_model=RiskStatsResponse)
def get_risk_stats(
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> RiskStatsResponse:
    """Return aggregated risk distribution, decision counts, factor frequencies, and alert count."""
    return risk_service.get_stats(db)


@router.get("/assessments", response_model=PaginatedResponse[RiskAssessmentResponse])
def list_risk_assessments(
    search: str | None = Query(default=None, max_length=150),
    risk_level: RiskLevel | None = Query(default=None),
    recommended_action: AccessDecision | None = Query(default=None),
    user_id: UUID | None = Query(default=None),
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    sort_by: RiskSortField = Query(default=RiskSortField.CREATED_AT),
    sort_order: SortOrder = Query(default=SortOrder.DESC),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[RiskAssessmentResponse]:
    """List persisted risk assessments with search, filtering, sorting, and pagination."""
    return risk_service.list_assessments(
        db,
        search=search,
        risk_level=risk_level,
        recommended_action=recommended_action,
        user_id=user_id,
        from_date=from_date,
        to_date=to_date,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.get("/assessments/{assessment_id}", response_model=RiskAssessmentResponse)
def get_risk_assessment(
    assessment_id: UUID,
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> RiskAssessmentResponse:
    """Retrieve a single risk assessment with full explainable factor contributions."""
    return risk_service.get_assessment(db, assessment_id)


@router.get("/alerts", response_model=PaginatedResponse[RiskAlertResponse])
def list_risk_alerts(
    alert_status: AlertStatus | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None, max_length=20),
    search: str | None = Query(default=None, max_length=150),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[RiskAlertResponse]:
    """List risk-scoped alerts from the unified `security_alerts` queue (`source='RISK'`)."""
    return risk_service.list_risk_alerts(
        db,
        alert_status=alert_status,
        severity=severity,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.post("/alerts/{alert_id}/acknowledge", response_model=RiskAlertResponse)
def acknowledge_risk_alert(
    alert_id: UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> RiskAlertResponse:
    """Acknowledge a RISK-sourced alert in the unified `security_alerts` queue."""
    return risk_service.acknowledge_risk_alert(
        db,
        alert_id=alert_id,
        actor_id=current_user.user.id,
    )
