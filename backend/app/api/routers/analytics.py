"""User Behaviour Analytics (UBA) router (`/api/analytics`)."""

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_db, require_roles
from app.schemas.analytics import (
    ActivityIngestRequest,
    ActivityIngestResponse,
    AnalyticsTrendsResponse,
    AnomalyResponse,
    LoginHistoryIngestRequest,
    LoginHistoryIngestResponse,
    LoginHistoryResponse,
    UserActivityResponse,
    UserBehaviourProfileResponse,
)
from app.schemas.common import PaginatedResponse
from app.services.analytics_service import analytics_service

router = APIRouter(prefix="/analytics", tags=["User Behaviour Analytics"])

_ADMIN_ANALYST_ROLES = ("Admin", "Security Analyst")


def _extract_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return None


@router.get("/activities", response_model=PaginatedResponse[UserActivityResponse])
def list_activities(
    user_id: UUID | None = Query(default=None),
    action: str | None = Query(default=None, max_length=120),
    resource_code: str | None = Query(default=None, max_length=120),
    outcome: str | None = Query(default=None, max_length=40),
    search: str | None = Query(default=None, max_length=150),
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[UserActivityResponse]:
    """List recorded user resource activities with filtering and pagination."""
    return analytics_service.list_activities(
        db,
        user_id=user_id,
        action=action,
        resource_code=resource_code,
        outcome=outcome,
        search=search,
        from_date=from_date,
        to_date=to_date,
        page=page,
        page_size=page_size,
    )


@router.post("/activities", response_model=ActivityIngestResponse, status_code=status.HTTP_201_CREATED)
def ingest_activity(
    payload: ActivityIngestRequest,
    request: Request,
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> ActivityIngestResponse:
    """Record a user resource activity and run rule-based UBA anomaly detection."""
    return analytics_service.ingest_activity_api(db, payload, request_ip=_extract_ip(request))


@router.get("/login-history", response_model=PaginatedResponse[LoginHistoryResponse])
def list_login_history(
    user_id: UUID | None = Query(default=None),
    email: str | None = Query(default=None, max_length=255),
    success: bool | None = Query(default=None),
    ip_address: str | None = Query(default=None, max_length=64),
    from_date: datetime | None = Query(default=None),
    to_date: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[LoginHistoryResponse]:
    """List authentication attempts with success/failure, user, email, IP, and date filtering."""
    return analytics_service.list_login_history(
        db,
        user_id=user_id,
        email=email,
        success=success,
        ip_address=ip_address,
        from_date=from_date,
        to_date=to_date,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/login-history",
    response_model=LoginHistoryIngestResponse,
    status_code=status.HTTP_201_CREATED,
)
def ingest_login_attempt(
    payload: LoginHistoryIngestRequest,
    request: Request,
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> LoginHistoryIngestResponse:
    """Record a login attempt (success/failure) and run rule-based UBA anomaly checks."""
    return analytics_service.ingest_login_api(
        db,
        payload,
        request_ip=_extract_ip(request),
        ua=request.headers.get("user-agent"),
    )


@router.get("/anomalies", response_model=PaginatedResponse[AnomalyResponse])
def list_anomalies(
    user_id: UUID | None = Query(default=None),
    severity: str | None = Query(default=None, max_length=20),
    anomaly_type: str | None = Query(default=None, max_length=80),
    resolved: bool | None = Query(default=None),
    search: str | None = Query(default=None, max_length=150),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AnomalyResponse]:
    """List rule-based detected user behaviour anomalies."""
    return analytics_service.list_anomalies(
        db,
        user_id=user_id,
        severity=severity,
        anomaly_type=anomaly_type,
        resolved=resolved,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.post("/anomalies/{anomaly_id}/resolve", response_model=AnomalyResponse)
def resolve_anomaly(
    anomaly_id: UUID,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> AnomalyResponse:
    """Resolve a UBA anomaly and append an audit log record."""
    return analytics_service.resolve_anomaly(db, anomaly_id, actor_id=current_user.user.id)


@router.get("/users/{user_id}/profile", response_model=UserBehaviourProfileResponse)
def get_user_behaviour_profile(
    user_id: UUID,
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> UserBehaviourProfileResponse:
    """Return computed behavioural baseline, recent logins, activities, and anomalies for a user."""
    return analytics_service.get_user_profile(db, user_id)


@router.get("/trends", response_model=AnalyticsTrendsResponse)
def get_analytics_trends(
    window: str = Query(default="7d", pattern="^(24h|7d|30d)$"),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> AnalyticsTrendsResponse:
    """Return time-series trends, hourly login profile, activity categories, and anomaly counts."""
    return analytics_service.get_trends(db, window=window)
