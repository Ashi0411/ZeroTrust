"""OWASP Top 10 / ASVS security verification tests for feature/auth-iam backend."""

import json
import logging
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import pyotp
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.exceptions import AppException
from app.core.logging import StructuredJsonFormatter
from app.core.security import (
    auth_rate_limiter,
    create_mfa_pending_token,
    create_password_reset_token,
    create_step_up_token,
    encrypt_mfa_secret,
)
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app.models.policy import Resource
from app.models.user import User
from app.services.iam_service import IAMService
from app.services.policy_engine import PolicyEngineService

STRONG_PASSWORD = "ZeroTrust!2026User"


@pytest.fixture()
def sec_env():
    auth_rate_limiter.reset()
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as db:
        IAMService.seed_baseline_iam(db)
        PolicyEngineService.seed_baseline_resources(db)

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


def _register_and_login(client: TestClient, email: str) -> tuple[str, str]:
    reg = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": STRONG_PASSWORD,
            "full_name": "Security User",
            "department": "Security",
        },
    )
    assert reg.status_code == 201
    login = client.post("/api/auth/login", json={"email": email, "password": STRONG_PASSWORD})
    assert login.status_code == 200
    return reg.json()["user"]["id"], login.json()["access_token"]


def test_jwt_token_type_confusion_and_tampered_signature_rejected(sec_env) -> None:
    SessionFactory, client = sec_env
    user_id_str, access_token = _register_and_login(client, "jwtsec@abctech.com")

    with SessionFactory() as db:
        user = db.scalar(select(User).where(User.email == "jwtsec@abctech.com"))
        assert user is not None
        mfa_pending, _ = create_mfa_pending_token(user_id=user.id)
        step_up, _ = create_step_up_token(user_id=user.id, session_id=uuid4())
        pwd_reset = create_password_reset_token(user_id=user.id, password_hash=user.password_hash)

    # Non-access JWTs must never be accepted as Bearer access tokens
    for wrong_token in (mfa_pending, step_up, pwd_reset):
        r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {wrong_token}"})
        assert r.status_code == 401
        assert r.json()["error"]["code"] == "INVALID_TOKEN_TYPE"

    # Tampered signature rejected
    tampered = access_token[:-4] + ("AAAA" if not access_token.endswith("AAAA") else "BBBB")
    r_bad = client.get("/api/auth/me", headers={"Authorization": f"Bearer {tampered}"})
    assert r_bad.status_code == 401
    assert r_bad.json()["error"]["code"] == "INVALID_TOKEN"
    assert user_id_str


def test_cross_user_step_up_token_theft_is_rejected(sec_env) -> None:
    SessionFactory, client = sec_env
    _, alice_token = _register_and_login(client, "alice.sec@abctech.com")
    _, bob_token = _register_and_login(client, "bob.sec@abctech.com")

    # Alice enrolls MFA and gets a valid step_up_token
    alice_headers = {"Authorization": f"Bearer {alice_token}"}
    uri = client.post("/api/mfa/setup", headers=alice_headers).json()["provisioning_uri"]
    secret = parse_qs(urlparse(uri).query)["secret"][0]
    totp = pyotp.TOTP(secret)
    client.post("/api/mfa/verify-setup", json={"otp_code": totp.now()}, headers=alice_headers)

    with SessionFactory() as db:
        alice = db.scalar(select(User).where(User.email == "alice.sec@abctech.com"))
        docs = db.scalar(select(Resource).where(Resource.code == "internal-documents"))
        assert alice is not None and docs is not None
        alice_step_up, _ = create_step_up_token(user_id=alice.id, session_id=uuid4())
        docs_id = str(docs.id)

    # Bob tries to replay Alice's step_up_token -> ignored/unverified, still forced to STEP_UP_MFA
    bob_headers = {"Authorization": f"Bearer {bob_token}"}
    resp = client.post(
        "/api/access/request",
        json={"resource_id": docs_id, "step_up_token": alice_step_up},
        headers=bob_headers,
    )
    assert resp.status_code == 200
    assert resp.json()["decision"] == "STEP_UP_MFA"
    assert resp.json()["step_up_verified"] is False


def test_sql_injection_payloads_safely_parameterized(sec_env) -> None:
    _, client = sec_env
    _register_and_login(client, "victim@abctech.com")

    sqli_login = client.post(
        "/api/auth/login",
        json={"email": "victim@abctech.com' OR '1'='1", "password": "anything"},
    )
    assert sqli_login.status_code in (401, 422)


def test_production_env_fails_closed_when_secrets_missing(monkeypatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("JWT_SECRET_KEY", "")
    monkeypatch.setenv("MFA_ENCRYPTION_KEY", "")

    try:
        with pytest.raises(AppException) as jwt_exc:
            create_mfa_pending_token(user_id=uuid4())
        assert jwt_exc.value.code == "SERVER_MISCONFIGURED"

        with pytest.raises(AppException) as mfa_exc:
            encrypt_mfa_secret("JBSWY3DPEHPK3PXP")
        assert mfa_exc.value.code == "SERVER_MISCONFIGURED"
    finally:
        get_settings.cache_clear()


def test_structured_logger_redacts_sensitive_fields() -> None:
    formatter = StructuredJsonFormatter()
    record = logging.LogRecord(
        name="zerotrust.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="security_audit_test",
        args=(),
        exc_info=None,
    )
    record.extra_fields = {
        "user_id": "u-123",
        "password": "PlaintextSecret!1",
        "access_token": "eyJhbGciOi...",
        "otp_code": "123456",
        "secret": "BASE32SECRET",
    }
    output = json.loads(formatter.format(record))
    assert output["user_id"] == "u-123"
    assert output["password"] == "[REDACTED]"
    assert output["access_token"] == "[REDACTED]"
    assert output["otp_code"] == "[REDACTED]"
    assert output["secret"] == "[REDACTED]"
