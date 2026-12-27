"""MFA & Step-Up MFA API endpoints."""

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth_context, get_db
from app.schemas.auth import LoginResponse, MessageResponse
from app.schemas.mfa import (
    MFADisableRequest,
    MFASetupResponse,
    MFAStatusResponse,
    MFAVerifyLoginRequest,
    MFAVerifySetupRequest,
    MFAVerifySetupResponse,
    StepUpMFARequest,
    StepUpMFAResponse,
)
from app.services.mfa_service import MFAService

router = APIRouter(prefix="/mfa", tags=["MFA"])


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@router.post("/setup", response_model=MFASetupResponse)
def mfa_setup(
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> MFASetupResponse:
    return MFAService.setup_mfa(db, auth.user)


@router.post("/verify-setup", response_model=MFAVerifySetupResponse)
def mfa_verify_setup(
    payload: MFAVerifySetupRequest,
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> MFAVerifySetupResponse:
    return MFAService.verify_setup(db, auth.user, payload.otp_code)


@router.post("/verify-login", response_model=LoginResponse)
def mfa_verify_login(
    payload: MFAVerifyLoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> LoginResponse:
    return MFAService.verify_login(
        db,
        payload,
        ip_address=_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
        header_device_id=request.headers.get("X-Device-Id"),
    )


@router.post("/step-up", response_model=StepUpMFAResponse)
def mfa_step_up(
    payload: StepUpMFARequest,
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> StepUpMFAResponse:
    return MFAService.verify_step_up(
        db,
        user=auth.user,
        session=auth.session,
        payload=payload,
    )


@router.post("/disable", response_model=MessageResponse)
def mfa_disable(
    payload: MFADisableRequest,
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> MessageResponse:
    MFAService.disable_mfa(db, auth.user, payload)
    return MessageResponse(message="MFA has been disabled.")


@router.get("/status", response_model=MFAStatusResponse)
def mfa_status(
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> MFAStatusResponse:
    return MFAService.get_status(db, auth.user)
