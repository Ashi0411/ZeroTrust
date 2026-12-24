"""Pydantic schemas for MFA and Step-Up MFA endpoints."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class MFASetupResponse(BaseModel):
    method_type: str = "TOTP"
    provisioning_uri: str
    issuer: str
    account_name: str
    message: str


class MFAVerifySetupRequest(BaseModel):
    otp_code: str = Field(min_length=6, max_length=8)


class MFAVerifySetupResponse(BaseModel):
    mfa_enabled: bool = True
    recovery_codes: list[str]
    message: str


class MFAVerifyLoginRequest(BaseModel):
    mfa_token: str = Field(min_length=16, max_length=1024)
    otp_code: str | None = Field(default=None, min_length=6, max_length=8)
    recovery_code: str | None = Field(default=None, min_length=6, max_length=32)


class StepUpMFARequest(BaseModel):
    otp_code: str = Field(min_length=6, max_length=8)
    access_request_id: UUID | None = None


class StepUpMFAResponse(BaseModel):
    step_up_token: str
    token_type: str = "step_up_mfa"
    expires_in: int
    access_request_id: UUID | None = None
    message: str


class MFADisableRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)
    otp_code: str | None = Field(default=None, min_length=6, max_length=8)
    recovery_code: str | None = Field(default=None, min_length=6, max_length=32)


class MFAStatusResponse(BaseModel):
    mfa_enabled: bool
    method_type: str | None = None
    verified_at: datetime | None = None
    last_used_at: datetime | None = None
    remaining_recovery_codes: int = 0
