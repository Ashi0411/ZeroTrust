"""Central Zero Trust Policy Decision Point (PDP) API endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth_context, get_db
from app.core.enums import AccessDecision
from app.schemas.common import PaginatedResponse
from app.schemas.policy import (
    AccessDecisionResponse,
    AccessRequestHistoryItem,
    AccessRequestInput,
)
from app.services.integrations import (
    DeviceTrustServiceProtocol,
    RiskAssessmentServiceProtocol,
    SecurityMonitoringServiceProtocol,
    get_device_trust_service,
    get_risk_assessment_service,
    get_security_monitoring_service,
)
from app.services.policy_engine import PolicyEngineService

router = APIRouter(prefix="/access", tags=["Access Decisions (PDP/PEP)"])


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@router.post("/request", response_model=AccessDecisionResponse)
def request_access(
    payload: AccessRequestInput,
    request: Request,
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
    device_trust_service: DeviceTrustServiceProtocol = Depends(get_device_trust_service),
    risk_assessment_service: RiskAssessmentServiceProtocol = Depends(get_risk_assessment_service),
    monitoring_service: SecurityMonitoringServiceProtocol = Depends(get_security_monitoring_service),
):
    decision_resp = PolicyEngineService.evaluate_access(
        db,
        user_id=auth.user.id,
        session_id=auth.session.id,
        user_roles=auth.roles,
        user_permissions=auth.permissions,
        resource_id=payload.resource_id,
        client_device_uuid=payload.device_id or request.headers.get("X-Device-Id"),
        step_up_token=payload.step_up_token or request.headers.get("X-Step-Up-Token"),
        request_meta={
            "ip_address": _client_ip(request),
            "user_agent": request.headers.get("User-Agent"),
            "path": request.url.path,
        },
        device_trust_service=device_trust_service,
        risk_assessment_service=risk_assessment_service,
        monitoring_service=monitoring_service,
    )

    if decision_resp.decision == AccessDecision.DENY:
        return JSONResponse(
            status_code=status.HTTP_403_FORBIDDEN,
            content=decision_resp.model_dump(mode="json"),
        )
    return decision_resp


@router.get("/requests", response_model=PaginatedResponse[AccessRequestHistoryItem])
def list_access_requests(
    search: str | None = Query(default=None, max_length=150),
    decision: AccessDecision | None = Query(default=None),
    resource_id: UUID | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AccessRequestHistoryItem]:
    can_view_all = "Admin" in auth.roles or "Security Analyst" in auth.roles
    items, total, total_pages = PolicyEngineService.list_access_requests(
        db,
        user_id=None if can_view_all else auth.user.id,
        search=search,
        decision=decision,
        resource_id=resource_id,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse[AccessRequestHistoryItem](
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
