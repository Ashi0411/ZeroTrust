"""Protected ABC Technologies Resources API endpoints with PEP enforcement."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth_context, get_db
from app.api.pep import enforce_resource_access
from app.schemas.policy import (
    AccessDecisionResponse,
    ProtectedResourceAccessResponse,
    ResourceOut,
)
from app.services.policy_engine import PolicyEngineService

router = APIRouter(prefix="/resources", tags=["Protected Resources"])


@router.get("", response_model=list[ResourceOut])
def list_resources(
    _auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> list[ResourceOut]:
    return PolicyEngineService.list_resources(db)


@router.get("/{resource_id}", response_model=ResourceOut)
def get_resource(
    resource_id: UUID,
    _auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> ResourceOut:
    return ResourceOut.model_validate(PolicyEngineService.get_resource(db, resource_id))


@router.get("/{resource_id}/access", response_model=ProtectedResourceAccessResponse)
@router.post("/{resource_id}/access", response_model=ProtectedResourceAccessResponse)
def access_protected_resource(
    resource_id: UUID,
    decision: AccessDecisionResponse = Depends(enforce_resource_access),
    db: Session = Depends(get_db),
) -> ProtectedResourceAccessResponse:
    """PEP-protected endpoint: only reachable when PDP returns ALLOW."""
    resource = PolicyEngineService.get_resource(db, resource_id)
    return ProtectedResourceAccessResponse(
        resource=ResourceOut.model_validate(resource),
        decision=decision,
        portal_data=PolicyEngineService.get_portal_payload(resource),
    )
