"""Device Trust Management router (`/api/devices`)."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, get_current_user, get_db, require_roles
from app.core.enums import DeviceTrustStatus
from app.core.exceptions import AppException
from app.schemas.common import PaginatedResponse
from app.schemas.device import (
    DeviceActionRequest,
    DeviceDetailResponse,
    DeviceHeartbeatRequest,
    DeviceRegisterRequest,
    DeviceResponse,
    DeviceSortField,
    DeviceTrustLookupResponse,
)
from app.schemas.user import SortOrder
from app.services.device_service import device_service

router = APIRouter(prefix="/devices", tags=["Device Trust Management"])

_ADMIN_ANALYST_ROLES = ("Admin", "Security Analyst")


def _extract_client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return None


@router.post("/register", response_model=DeviceResponse, status_code=status.HTTP_201_CREATED)
def register_device(
    payload: DeviceRegisterRequest,
    request: Request,
    x_device_id: str | None = Header(default=None, alias="X-Device-Id"),
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DeviceResponse:
    """Register the authenticated user's browser/device (always starts as PENDING)."""
    return device_service.register_device(
        db,
        user_id=current_user.user.id,
        payload=payload,
        header_device_uuid=x_device_id,
        ip_address=_extract_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )


@router.get("/trust-lookup", response_model=DeviceTrustLookupResponse)
def lookup_device_trust(
    user_id: UUID = Query(..., description="Owner user UUID"),
    client_device_uuid: str | None = Query(default=None, description="Client X-Device-Id UUID"),
    _current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> DeviceTrustLookupResponse:
    """Read-only authoritative trust lookup endpoint for PDP diagnostics and admin testing."""
    result = device_service.get_device_trust(
        db,
        user_id=user_id,
        client_device_uuid=client_device_uuid,
        auto_record_unknown=False,
    )
    return DeviceTrustLookupResponse(
        device_id=result.device_id,
        user_id=user_id,
        client_device_uuid=client_device_uuid,
        trust_status=result.trust_status,
        trust_score=result.trust_score,
        is_simulated_posture=result.is_simulated_posture,
        last_seen_at=result.last_seen_at,
    )


@router.get("", response_model=PaginatedResponse[DeviceResponse])
def list_devices(
    search: str | None = Query(default=None, max_length=150),
    trust_status: DeviceTrustStatus | None = Query(default=None),
    os_family: str | None = Query(default=None, max_length=40),
    user_id: UUID | None = Query(default=None, description="Admin/Analyst filter by owner UUID"),
    sort_by: DeviceSortField = Query(default=DeviceSortField.LAST_SEEN_AT),
    sort_order: SortOrder = Query(default=SortOrder.DESC),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[DeviceResponse]:
    """List devices (Admin/Security Analyst see all; other roles see only their own devices)."""
    is_privileged = current_user.has_any_role(*_ADMIN_ANALYST_ROLES)
    effective_owner_id = user_id if is_privileged else current_user.user.id
    return device_service.list_devices(
        db,
        owner_user_id=effective_owner_id,
        search=search,
        trust_status=trust_status,
        os_family=os_family,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.get("/{device_id}", response_model=DeviceDetailResponse)
def get_device_detail(
    device_id: UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DeviceDetailResponse:
    """View device details, simulated posture snapshot, and verification history."""
    detail = device_service.get_device_detail(db, device_id)
    if detail.user_id != current_user.user.id and not current_user.has_any_role(*_ADMIN_ANALYST_ROLES):
        raise AppException(
            code="FORBIDDEN",
            message="You do not have permission to view this device.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return detail


@router.post("/{device_id}/approve", response_model=DeviceDetailResponse)
def approve_device(
    device_id: UUID,
    payload: DeviceActionRequest | None = None,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> DeviceDetailResponse:
    """Approve a device (`TRUSTED`) and record verification history."""
    return device_service.approve_device(
        db,
        device_id=device_id,
        actor_id=current_user.user.id,
        reason=payload.reason if payload else None,
    )


@router.post("/{device_id}/untrust", response_model=DeviceDetailResponse)
def untrust_device(
    device_id: UUID,
    payload: DeviceActionRequest | None = None,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> DeviceDetailResponse:
    """Mark a device as `UNTRUSTED` pending re-verification."""
    return device_service.untrust_device(
        db,
        device_id=device_id,
        actor_id=current_user.user.id,
        reason=payload.reason if payload else None,
    )


@router.post("/{device_id}/revoke", response_model=DeviceDetailResponse)
def revoke_device(
    device_id: UUID,
    payload: DeviceActionRequest | None = None,
    current_user: CurrentUser = Depends(require_roles(*_ADMIN_ANALYST_ROLES)),
    db: Session = Depends(get_db),
) -> DeviceDetailResponse:
    """Revoke device trust (`REVOKED`), invalidate bound sessions, and emit a security event."""
    return device_service.revoke_device(
        db,
        device_id=device_id,
        actor_id=current_user.user.id,
        reason=payload.reason if payload else None,
    )


@router.post("/{device_id}/heartbeat", response_model=DeviceResponse)
def device_heartbeat(
    device_id: UUID,
    payload: DeviceHeartbeatRequest,
    request: Request,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DeviceResponse:
    """Update last-seen web/HTTP metadata for an active device (never alters trust status)."""
    return device_service.record_heartbeat(
        db,
        device_id=device_id,
        actor_id=current_user.user.id,
        is_privileged=current_user.has_any_role(*_ADMIN_ANALYST_ROLES),
        payload=payload,
        ip_address=_extract_client_ip(request),
    )
