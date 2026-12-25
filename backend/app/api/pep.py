"""Reusable FastAPI Policy Enforcement Point (PEP) dependency.

Every protected resource access endpoint depends on `enforce_resource_access`
so no client can bypass the Central Zero Trust Policy Decision Point (PDP).
"""

from uuid import UUID

from fastapi import Depends, Request, status
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth_context, get_db
from app.core.enums import AccessDecision
from app.core.exceptions import AppException
from app.schemas.policy import AccessDecisionResponse
from app.services.integrations import (
    DeviceTrustServiceProtocol,
    RiskAssessmentServiceProtocol,
    SecurityMonitoringServiceProtocol,
    get_device_trust_service,
    get_risk_assessment_service,
    get_security_monitoring_service,
)
from app.services.policy_engine import PolicyEngineService


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def enforce_resource_access(
    resource_id: UUID,
    request: Request,
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
    device_trust_service: DeviceTrustServiceProtocol = Depends(get_device_trust_service),
    risk_assessment_service: RiskAssessmentServiceProtocol = Depends(get_risk_assessment_service),
    monitoring_service: SecurityMonitoringServiceProtocol = Depends(get_security_monitoring_service),
) -> AccessDecisionResponse:
    """Invoke the PDP and strictly enforce ALLOW vs. STEP_UP_MFA / DENY."""
    decision_resp = PolicyEngineService.evaluate_access(
        db,
        user_id=auth.user.id,
        session_id=auth.session.id,
        user_roles=auth.roles,
        user_permissions=auth.permissions,
        resource_id=resource_id,
        client_device_uuid=request.headers.get("X-Device-Id"),
        step_up_token=request.headers.get("X-Step-Up-Token"),
        request_meta={
            "ip_address": _client_ip(request),
            "user_agent": request.headers.get("User-Agent"),
            "path": request.url.path,
        },
        device_trust_service=device_trust_service,
        risk_assessment_service=risk_assessment_service,
        monitoring_service=monitoring_service,
    )

    if decision_resp.decision == AccessDecision.STEP_UP_MFA:
        raise AppException(
            code="STEP_UP_MFA_REQUIRED",
            message="Additional MFA verification is required before accessing this resource.",
            status_code=status.HTTP_403_FORBIDDEN,
            details={
                "decision": decision_resp.decision.value,
                "access_request_id": str(decision_resp.access_request_id),
                "reasons": decision_resp.reasons,
            },
        )

    if decision_resp.decision != AccessDecision.ALLOW:
        raise AppException(
            code="ACCESS_DENIED",
            message="Access denied by Zero Trust policy.",
            status_code=status.HTTP_403_FORBIDDEN,
            details={
                "decision": decision_resp.decision.value,
                "access_request_id": str(decision_resp.access_request_id),
                "reasons": decision_resp.reasons,
            },
        )

    return decision_resp
