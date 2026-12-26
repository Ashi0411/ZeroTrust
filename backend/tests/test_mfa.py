"""Comprehensive tests for Prompt 05 MFA & Step-Up MFA module."""

from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import pyotp
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import auth_rate_limiter, decode_token
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app.models.mfa import MFAMethod, RecoveryCode

STRONG_PASSWORD = "ZeroTrust!2026User"


@pytest.fixture()
def db_and_client():
    auth_rate_limiter.reset()
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield TestingSessionLocal, client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    auth_rate_limiter.reset()


def _register_and_login(client: TestClient, email: str = "mfauser@abctech.com") -> str:
    reg = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": STRONG_PASSWORD,
            "full_name": "MFA Test User",
            "department": "IT",
        },
    )
    assert reg.status_code == 201
    login = client.post("/api/auth/login", json={"email": email, "password": STRONG_PASSWORD})
    assert login.status_code == 200
    return login.json()["access_token"]


def _extract_secret(provisioning_uri: str) -> str:
    parsed = urlparse(provisioning_uri)
    params = parse_qs(parsed.query)
    return params["secret"][0]


def test_mfa_setup_encrypted_storage_and_verify_enable(db_and_client) -> None:
    SessionFactory, client = db_and_client
    access_token = _register_and_login(client)
    headers = {"Authorization": f"Bearer {access_token}"}

    # Initial status is disabled
    st0 = client.get("/api/mfa/status", headers=headers)
    assert st0.status_code == 200
    assert st0.json()["mfa_enabled"] is False

    # Setup generates provisioning URI and stores encrypted secret (not plaintext)
    setup = client.post("/api/mfa/setup", headers=headers)
    assert setup.status_code == 200
    uri = setup.json()["provisioning_uri"]
    assert uri.startswith("otpauth://totp/")
    secret = _extract_secret(uri)

    with SessionFactory() as db:
        method = db.scalar(select(MFAMethod))
        assert method is not None
        assert method.is_enabled is False
        assert secret not in method.secret_encrypted

    # Invalid OTP rejected; MFA stays disabled
    bad = client.post("/api/mfa/verify-setup", json={"otp_code": "000000"}, headers=headers)
    assert bad.status_code == 401
    assert bad.json()["error"]["code"] == "INVALID_OTP"

    # Valid OTP enables MFA and returns 8 single-use recovery codes (stored hashed)
    valid_otp = pyotp.TOTP(secret).now()
    enabled = client.post("/api/mfa/verify-setup", json={"otp_code": valid_otp}, headers=headers)
    assert enabled.status_code == 200
    codes = enabled.json()["recovery_codes"]
    assert len(codes) == 8

    with SessionFactory() as db:
        stored_codes = db.scalars(select(RecoveryCode)).all()
        assert len(stored_codes) == 8
        for rec in stored_codes:
            assert rec.code_hash not in codes

    st1 = client.get("/api/mfa/status", headers=headers)
    assert st1.status_code == 200
    assert st1.json()["mfa_enabled"] is True
    assert st1.json()["remaining_recovery_codes"] == 8


def test_mfa_login_flow_replay_guard_and_recovery_code_single_use(db_and_client) -> None:
    SessionFactory, client = db_and_client
    access_token = _register_and_login(client)
    headers = {"Authorization": f"Bearer {access_token}"}

    uri = client.post("/api/mfa/setup", headers=headers).json()["provisioning_uri"]
    secret = _extract_secret(uri)
    totp = pyotp.TOTP(secret)

    # Enable MFA
    setup_verify = client.post(
        "/api/mfa/verify-setup",
        json={"otp_code": totp.now()},
        headers=headers,
    )
    assert setup_verify.status_code == 200
    recovery_codes = setup_verify.json()["recovery_codes"]

    # Login triggers MFA challenge
    login1 = client.post(
        "/api/auth/login",
        json={"email": "mfauser@abctech.com", "password": STRONG_PASSWORD},
    )
    assert login1.status_code == 200
    assert login1.json()["mfa_required"] is True
    mfa_token = login1.json()["mfa_token"]

    # Replaying the exact OTP from the same 30s slot used in verify-setup is blocked
    replay = client.post(
        "/api/mfa/verify-login",
        json={"mfa_token": mfa_token, "otp_code": totp.now()},
    )
    assert replay.status_code == 401
    assert replay.json()["error"]["code"] == "OTP_ALREADY_USED"

    # Simulate next TOTP time window by backdating last_used_at
    with SessionFactory() as db:
        method = db.scalar(select(MFAMethod))
        assert method is not None
        method.last_used_at = datetime.now(UTC) - timedelta(seconds=60)
        db.commit()

    # Valid OTP completes MFA login with mfa_verified=True
    verified = client.post(
        "/api/mfa/verify-login",
        json={"mfa_token": mfa_token, "otp_code": totp.now()},
    )
    assert verified.status_code == 200
    mfa_access = verified.json()["access_token"]
    assert mfa_access
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {mfa_access}"})
    assert me.status_code == 200
    assert me.json()["mfa_verified"] is True

    # Recovery code works once, then is rejected on reuse
    login2 = client.post(
        "/api/auth/login",
        json={"email": "mfauser@abctech.com", "password": STRONG_PASSWORD},
    ).json()
    rec_login = client.post(
        "/api/mfa/verify-login",
        json={"mfa_token": login2["mfa_token"], "recovery_code": recovery_codes[0]},
    )
    assert rec_login.status_code == 200

    rec_reuse = client.post(
        "/api/mfa/verify-login",
        json={"mfa_token": login2["mfa_token"], "recovery_code": recovery_codes[0]},
    )
    assert rec_reuse.status_code == 401
    assert rec_reuse.json()["error"]["code"] == "INVALID_RECOVERY_CODE"

    st = client.get("/api/mfa/status", headers={"Authorization": f"Bearer {mfa_access}"})
    assert st.json()["remaining_recovery_codes"] == 7


def test_step_up_mfa_issues_scoped_token(db_and_client) -> None:
    SessionFactory, client = db_and_client
    access_token = _register_and_login(client)
    headers = {"Authorization": f"Bearer {access_token}"}

    uri = client.post("/api/mfa/setup", headers=headers).json()["provisioning_uri"]
    secret = _extract_secret(uri)
    totp = pyotp.TOTP(secret)

    client.post("/api/mfa/verify-setup", json={"otp_code": totp.now()}, headers=headers)

    # Backdate last_used_at to simulate a fresh TOTP step for step-up challenge
    with SessionFactory() as db:
        method = db.scalar(select(MFAMethod))
        assert method is not None
        method.last_used_at = datetime.now(UTC) - timedelta(seconds=60)
        db.commit()

    req_id = str(uuid4())
    step_up = client.post(
        "/api/mfa/step-up",
        json={"otp_code": totp.now(), "access_request_id": req_id},
        headers=headers,
    )
    assert step_up.status_code == 200
    body = step_up.json()
    assert body["token_type"] == "step_up_mfa"
    assert body["access_request_id"] == req_id

    claims = decode_token(body["step_up_token"], expected_type="step_up_mfa")
    assert claims["access_request_id"] == req_id


def test_mfa_disable_requires_password_and_code_and_rate_limiting(db_and_client) -> None:
    _, client = db_and_client
    access_token = _register_and_login(client)
    headers = {"Authorization": f"Bearer {access_token}"}

    uri = client.post("/api/mfa/setup", headers=headers).json()["provisioning_uri"]
    secret = _extract_secret(uri)
    totp = pyotp.TOTP(secret)
    codes = client.post(
        "/api/mfa/verify-setup",
        json={"otp_code": totp.now()},
        headers=headers,
    ).json()["recovery_codes"]

    # Wrong password rejected
    bad_pw = client.post(
        "/api/mfa/disable",
        json={"password": "WrongPassword!1", "recovery_code": codes[0]},
        headers=headers,
    )
    assert bad_pw.status_code == 401

    # Valid password + recovery code disables MFA
    ok = client.post(
        "/api/mfa/disable",
        json={"password": STRONG_PASSWORD, "recovery_code": codes[0]},
        headers=headers,
    )
    assert ok.status_code == 200

    st = client.get("/api/mfa/status", headers=headers)
    assert st.json()["mfa_enabled"] is False
    assert st.json()["remaining_recovery_codes"] == 0

    # OTP rate limiting triggers 429 after 5 rapid attempts on verify-setup
    client.post("/api/mfa/setup", headers=headers)
    auth_rate_limiter.reset()
    for _ in range(5):
        r = client.post("/api/mfa/verify-setup", json={"otp_code": "111111"}, headers=headers)
        assert r.status_code == 401
    throttled = client.post("/api/mfa/verify-setup", json={"otp_code": "111111"}, headers=headers)
    assert throttled.status_code == 429
    assert throttled.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"
