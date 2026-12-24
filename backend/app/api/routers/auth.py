"""Authentication & Employee Self-Registration API endpoints."""

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth_context, get_db
from app.core.config import get_settings
from app.core.security import auth_rate_limiter
from app.schemas.auth import (
    CurrentUserResponse,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    LoginResponse,
    MessageResponse,
    RefreshRequest,
    RegisterRequest,
    RegisterResponse,
    ResetPasswordRequest,
    TokenRefreshResponse,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def register_employee(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> RegisterResponse:
    settings = get_settings()
    auth_rate_limiter.check(
        f"register:{_client_ip(request)}",
        max_requests=settings.auth_rate_limit_requests,
        window_seconds=settings.auth_rate_limit_window_seconds,
    )
    return AuthService.register_employee(db, payload)


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> LoginResponse:
    settings = get_settings()
    ip = _client_ip(request)
    auth_rate_limiter.check(
        f"login:{ip}",
        max_requests=settings.auth_rate_limit_requests,
        window_seconds=settings.auth_rate_limit_window_seconds,
    )
    return AuthService.login(
        db,
        payload,
        ip_address=ip,
        user_agent=request.headers.get("User-Agent"),
        header_device_id=request.headers.get("X-Device-Id"),
    )


@router.post("/refresh", response_model=TokenRefreshResponse)
def refresh_tokens(
    payload: RefreshRequest,
    db: Session = Depends(get_db),
) -> TokenRefreshResponse:
    return AuthService.refresh_session(db, payload.refresh_token)


@router.post("/logout", response_model=MessageResponse)
def logout(
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> MessageResponse:
    AuthService.logout(db, auth.session)
    return MessageResponse(message="Logged out successfully.")


@router.get("/me", response_model=CurrentUserResponse)
def get_me(
    auth: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> CurrentUserResponse:
    return CurrentUserResponse(
        user=AuthService.to_user_summary(db, auth.user, roles=auth.roles),
        session_id=auth.session.id,
        mfa_verified=auth.mfa_verified,
    )


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ForgotPasswordResponse:
    settings = get_settings()
    auth_rate_limiter.check(
        f"forgot:{_client_ip(request)}",
        max_requests=settings.auth_rate_limit_requests,
        window_seconds=settings.auth_rate_limit_window_seconds,
    )
    return AuthService.request_password_reset(db, payload.email)


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
) -> MessageResponse:
    AuthService.reset_password(db, payload.reset_token, payload.new_password)
    return MessageResponse(message="Password has been reset successfully.")
