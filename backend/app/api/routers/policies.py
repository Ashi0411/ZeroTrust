"""Dynamic Access Policies CRUD API endpoints (Admin managed)."""

from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_db, require_permission
from app.schemas.auth import MessageResponse
from app.schemas.policy import PolicyCreateRequest, PolicyOut, PolicyUpdateRequest
from app.services.integrations import (
    SecurityMonitoringServiceProtocol,
    get_security_monitoring_service,
)
from app.services.policy_engine import PolicyEngineService

router = APIRouter(prefix="/policies", tags=["Access Policies"])


@router.get("", response_model=list[PolicyOut])
def list_policies(
    _auth: AuthContext = Depends(require_permission("policies:read")),
    db: Session = Depends(get_db),
) -> list[PolicyOut]:
    return PolicyEngineService.list_policies(db)


@router.post("", response_model=PolicyOut, status_code=status.HTTP_201_CREATED)
def create_policy(
    payload: PolicyCreateRequest,
    auth: AuthContext = Depends(require_permission("policies:manage")),
    db: Session = Depends(get_db),
    monitoring_service: SecurityMonitoringServiceProtocol = Depends(get_security_monitoring_service),
) -> PolicyOut:
    return PolicyEngineService.create_policy(
        db,
        payload,
        actor_id=auth.user.id,
        monitoring_service=monitoring_service,
    )


@router.patch("/{policy_id}", response_model=PolicyOut)
def update_policy(
    policy_id: UUID,
    payload: PolicyUpdateRequest,
    auth: AuthContext = Depends(require_permission("policies:manage")),
    db: Session = Depends(get_db),
    monitoring_service: SecurityMonitoringServiceProtocol = Depends(get_security_monitoring_service),
) -> PolicyOut:
    return PolicyEngineService.update_policy(
        db,
        policy_id,
        payload,
        actor_id=auth.user.id,
        monitoring_service=monitoring_service,
    )


@router.delete("/{policy_id}", response_model=MessageResponse)
def delete_policy(
    policy_id: UUID,
    auth: AuthContext = Depends(require_permission("policies:manage")),
    db: Session = Depends(get_db),
    monitoring_service: SecurityMonitoringServiceProtocol = Depends(get_security_monitoring_service),
) -> MessageResponse:
    PolicyEngineService.delete_policy(
        db,
        policy_id,
        actor_id=auth.user.id,
        monitoring_service=monitoring_service,
    )
    return MessageResponse(message="Access policy deleted successfully.")
