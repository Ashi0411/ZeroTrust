"""End-to-end integration tests wiring Auth -> MFA -> IAM -> PDP/PEP -> Protected Resources."""

from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import pyotp
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import auth_rate_limiter
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app.models.mfa import MFAMethod
from app.models.policy import Resource
from app.services.iam_service import IAMService
from app.services.policy_engine import PolicyEngineService

STRONG_PASSWORD = "ZeroTrust!2026User"


@pytest.fixture()
def e2e_env():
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


def test_full_zero_trust_lifecycle_with_default_fallback_adapters(e2e_env) -> None:
    """Exercise the entire Auth -> MFA -> IAM -> PDP -> Step-Up -> PEP -> Logout flow."""
    SessionFactory, client = e2e_env
    device_uuid = str(uuid4())

    # 1. Employee self-registration
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "e2e.employee@abctech.com",
            "password": STRONG_PASSWORD,
            "full_name": "E2E Employee",
            "department": "Operations",
        },
    )
    assert reg.status_code == 201
    assert reg.json()["user"]["roles"] == ["Employee"]

    # 2. Initial login & MFA enrollment
    login1 = client.post(
        "/api/auth/login",
        json={"email": "e2e.employee@abctech.com", "password": STRONG_PASSWORD},
        headers={"X-Device-Id": device_uuid},
    )
    assert login1.status_code == 200
    token1 = login1.json()["access_token"]

    setup = client.post("/api/mfa/setup", headers={"Authorization": f"Bearer {token1}"})
    assert setup.status_code == 200
    secret = parse_qs(urlparse(setup.json()["provisioning_uri"]).query)["secret"][0]
    totp = pyotp.TOTP(secret)

    verify_setup = client.post(
        "/api/mfa/verify-setup",
        json={"otp_code": totp.now()},
        headers={"Authorization": f"Bearer {token1}"},
    )
    assert verify_setup.status_code == 200

    # 3. Fresh login requires MFA challenge -> verify-login -> full JWT (mfa_verified=True)
    with SessionFactory() as db:
        method = db.scalar(select(MFAMethod))
        assert method is not None
        method.last_used_at = datetime.now(UTC) - timedelta(seconds=60)
        db.commit()

    login2 = client.post(
        "/api/auth/login",
        json={"email": "e2e.employee@abctech.com", "password": STRONG_PASSWORD},
        headers={"X-Device-Id": device_uuid},
    )
    assert login2.status_code == 200
    assert login2.json()["mfa_required"] is True

    mfa_done = client.post(
        "/api/mfa/verify-login",
        json={"mfa_token": login2.json()["mfa_token"], "otp_code": totp.now()},
    )
    assert mfa_done.status_code == 200
    access_token = mfa_done.json()["access_token"]
    refresh_token = mfa_done.json()["refresh_token"]
    headers = {"Authorization": f"Bearer {access_token}", "X-Device-Id": device_uuid}

    # 4. Lookup ABC Technologies resources
    with SessionFactory() as db:
        docs_res = db.scalar(select(Resource).where(Resource.code == "internal-documents"))
        finance_res = db.scalar(select(Resource).where(Resource.code == "finance-portal"))
        assert docs_res is not None and finance_res is not None
        docs_id = str(docs_res.id)
        finance_id = str(finance_res.id)

    # 5. Unauthorized portal (Finance) -> DENY (IAM hard override)
    finance_deny = client.post("/api/access/request", json={"resource_id": finance_id}, headers=headers)
    assert finance_deny.status_code == 403
    assert finance_deny.json()["decision"] == "DENY"

    # 6. Authorized portal (Internal Documents) on new PENDING device (score 35) -> STEP_UP_MFA
    docs_step_up = client.post("/api/access/request", json={"resource_id": docs_id}, headers=headers)
    assert docs_step_up.status_code == 200
    assert docs_step_up.json()["decision"] == "STEP_UP_MFA"
    req_id = docs_step_up.json()["access_request_id"]

    # 7. Complete Step-Up MFA & re-evaluate PDP -> ALLOW, then access PEP resource
    with SessionFactory() as db:
        method = db.scalar(select(MFAMethod))
        assert method is not None
        method.last_used_at = datetime.now(UTC) - timedelta(seconds=60)
        db.commit()

    step_up_resp = client.post(
        "/api/mfa/step-up",
        json={"otp_code": totp.now(), "access_request_id": req_id},
        headers=headers,
    )
    assert step_up_resp.status_code == 200
    step_up_token = step_up_resp.json()["step_up_token"]

    docs_allow = client.post(
        "/api/access/request",
        json={"resource_id": docs_id, "step_up_token": step_up_token},
        headers=headers,
    )
    assert docs_allow.status_code == 200
    assert docs_allow.json()["decision"] == "ALLOW"

    pep_portal = client.get(
        f"/api/resources/{docs_id}/access",
        headers={**headers, "X-Step-Up-Token": step_up_token},
    )
    assert pep_portal.status_code == 200
    assert pep_portal.json()["portal_data"]["portal"] == "Internal Confidential Documents"

    # 8. Verify standardized paginated access history
    history = client.get("/api/access/requests?page=1&page_size=10", headers=headers)
    assert history.status_code == 200
    hist_body = history.json()
    assert hist_body["total"] == 4
    assert hist_body["page"] == 1
    assert hist_body["total_pages"] == 1
    assert len(hist_body["items"]) == 4

    # 9. Refresh token rotation -> Logout -> Revoked token rejected
    rotated = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
    assert rotated.status_code == 200
    new_access = rotated.json()["access_token"]

    logout = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {new_access}"})
    assert logout.status_code == 200

    after_logout = client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_access}"})
    assert after_logout.status_code == 401
