"""Main Dashboard Summary Stats router (`/api/dashboard`)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_db, require_roles
from app.schemas.dashboard import DashboardStatsResponse
from app.services.dashboard_service import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

_DASHBOARD_ROLES = ("Admin", "Security Analyst", "Manager")


@router.get("/stats", response_model=DashboardStatsResponse)
def get_dashboard_stats(
    _current_user: CurrentUser = Depends(require_roles(*_DASHBOARD_ROLES)),
    db: Session = Depends(get_db),
) -> DashboardStatsResponse:
    """Return live cross-module KPIs, activity series, risk distribution, and alerts summary."""
    return dashboard_service.get_stats(db)
