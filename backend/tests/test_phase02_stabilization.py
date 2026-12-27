"""Phase 02 stabilization tests: strict FKs, live Auth/MFA telemetry, access history, and seeding."""

from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import pyotp
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.enums import DeviceTrustStatus
from app.core.security import auth_rate_limiter
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app.models.analytics import LoginHistory, UserActivity
from app.models.auth import UserSession
from app.models.device import Device
from app.models.iam import Role, UserRole
from app.models.mfa import MFAMethod
from app.models.monitoring import AuditLog, SecurityEvent
from app.models.policy import AccessPolicy, Resource
from app.models.user import User
from app.services.device_service import build_simulated_posture
from app.services.iam_service import IAMService
from app.services.policy_engine import PolicyEngineService
from app.services.risk_service import risk_service
from scripts.seed_demo import seed_demo_environment

STRONG_PASSWORD = "ZeroTrust!2026User"


@pytest.fixture()
def phase02_env():
    auth_rate_limiter.reset()
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as db:
        # Verify PRAGMA foreign_keys=ON is truly active
        fk_state = db.execute(text("PRAGMA foreign_keys")).scalar()
        assert fk_state == 1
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


def test_login_and_mfa_verify_login_resolve_device_fk_strictly(phase02_env) -> None:
    """Verify sessions.device_id stores valid devices.id under PRAGMA foreign_keys=ON."""
    SessionFactory, client = phase02_env
    browser_uuid = str(uuid4())

    reg = client.post(
        "/api/auth/register",
        json={
            "email": "fkuser@abctech.com",
            "password": STRONG_PASSWORD,
            "full_name": "FK Verified User",
            "department": "IT",
        },
    )
    assert reg.status_code == 201

    # 1. Login with X-Device-Id resolves/auto-records Device row and stores devices.id on session
    login1 = client.post(
        "/api/auth/login",
        json={"email": "fkuser@abctech.com", "password": STRONG_PASSWORD},
        headers={"X-Device-Id": browser_uuid},
    )
    assert login1.status_code == 200
    token1 = login1.json()["access_token"]

    with SessionFactory() as db:
        device = db.scalar(select(Device).where(Device.client_device_uuid == browser_uuid))
        session1 = db.scalar(select(UserSession))
        assert device is not None
        assert session1 is not None
        assert session1.device_id == device.id
        assert str(session1.device_id) != browser_uuid

    # 2. Enable MFA and complete verify-login with the same X-Device-Id under strict FK
    headers = {"Authorization": f"Bearer {token1}"}
    uri = client.post("/api/mfa/setup", headers=headers).json()["provisioning_uri"]
    secret = parse_qs(urlparse(uri).query)["secret"][0]
    totp = pyotp.TOTP(secret)
    assert (
        client.post("/api/mfa/verify-setup", json={"otp_code": totp.now()}, headers=headers).status_code
        == 200
    )

    with SessionFactory() as db:
        method = db.scalar(select(MFAMethod))
        assert method is not None
        method.last_used_at = datetime.now(UTC) - timedelta(seconds=60)
        db.commit()

    login2 = client.post(
        "/api/auth/login",
        json={"email": "fkuser@abctech.com", "password": STRONG_PASSWORD},
        headers={"X-Device-Id": browser_uuid},
    )
    assert login2.status_code == 200
    assert login2.json()["mfa_required"] is True

    mfa_verified = client.post(
        "/api/mfa/verify-login",
        json={"mfa_token": login2.json()["mfa_token"], "otp_code": totp.now()},
        headers={"X-Device-Id": browser_uuid},
    )
    assert mfa_verified.status_code == 200

    with SessionFactory() as db:
        device = db.scalar(select(Device).where(Device.client_device_uuid == browser_uuid))
        sessions = db.scalars(select(UserSession)).all()
        assert device is not None
        assert len(sessions) == 2
        assert all(s.device_id == device.id for s in sessions)


def test_live_auth_and_mfa_telemetry_populates_uba_monitoring_and_risk_score(phase02_env) -> None:
    """Failed logins, lockouts, and MFA flows feed UBA, Monitoring, and Risk scoring."""
    SessionFactory, client = phase02_env
    browser_uuid = str(uuid4())

    reg = client.post(
        "/api/auth/register",
        json={
            "email": "telemetry@abctech.com",
            "password": STRONG_PASSWORD,
            "full_name": "Telemetry User",
            "department": "Finance",
        },
    )
    assert reg.status_code == 201

    # Trigger 5 failed logins -> lockout
    for _ in range(5):
        r = client.post(
            "/api/auth/login",
            json={"email": "telemetry@abctech.com", "password": "WrongPassword!99"},
            headers={"X-Device-Id": browser_uuid},
        )
        assert r.status_code == 401

    locked = client.post(
        "/api/auth/login",
        json={"email": "telemetry@abctech.com", "password": STRONG_PASSWORD},
        headers={"X-Device-Id": browser_uuid},
    )
    assert locked.status_code == 429

    with SessionFactory() as db:
        user = db.scalar(select(User).where(User.email == "telemetry@abctech.com"))
        assert user is not None

        failed_logins = db.scalars(
            select(LoginHistory).where(
                LoginHistory.user_id == user.id,
                LoginHistory.success.is_(False),
            )
        ).all()
        assert len(failed_logins) == 6

        activities = db.scalars(select(UserActivity).where(UserActivity.user_id == user.id)).all()
        assert any(a.action == "employee_registered" for a in activities)

        events = db.scalars(select(SecurityEvent).where(SecurityEvent.user_id == user.id)).all()
        event_types = {e.event_type for e in events}
        assert "AUTH_LOGIN_FAILED" in event_types
        assert "AUTH_ACCOUNT_LOCKED" in event_types
        assert "AUTH_LOCKED_ACCOUNT_ATTEMPT" in event_types

        audits = db.scalars(select(AuditLog).where(AuditLog.actor_user_id == user.id)).all()
        assert any(a.action == "employee_registered" for a in audits)

        # Risk Engine picks up the live `repeated_failed_logins` 20-point factor automatically!
        from app.services.integrations import DeviceTrustResult

        risk_res = risk_service.evaluate_risk(
            db,
            user.id,
            DeviceTrustResult(device_id=None, trust_status=DeviceTrustStatus.TRUSTED, trust_score=95),
            {"resource_code": "finance-portal", "sensitivity": "CRITICAL"},
            {"ip_address": "127.0.0.1"},
        )
        factor_ids = {f["id"] for f in risk_res.factors if f.get("triggered")}
        assert "repeated_failed_logins" in factor_ids
        assert risk_res.score >= 20


def test_access_requests_filtering_and_enriched_display_fields(phase02_env) -> None:
    """GET /api/access/requests supports search, decision, resource_id filters and enriched fields."""
    SessionFactory, client = phase02_env
    browser_uuid = str(uuid4())

    # Register employee and promote to Admin so they can view all & access resources
    client.post(
        "/api/auth/register",
        json={
            "email": "history.admin@abctech.com",
            "password": STRONG_PASSWORD,
            "full_name": "History Admin",
            "department": "Security",
        },
    )
    with SessionFactory() as db:
        user = db.scalar(select(User).where(User.email == "history.admin@abctech.com"))
        admin_role = db.scalar(select(Role).where(Role.name == "Admin"))
        assert user and admin_role
        db.add(UserRole(user_id=user.id, role_id=admin_role.id))
        db.commit()

    login = client.post(
        "/api/auth/login",
        json={"email": "history.admin@abctech.com", "password": STRONG_PASSWORD},
        headers={"X-Device-Id": browser_uuid},
    ).json()
    headers = {"Authorization": f"Bearer {login['access_token']}", "X-Device-Id": browser_uuid}

    with SessionFactory() as db:
        device = db.scalar(select(Device).where(Device.client_device_uuid == browser_uuid))
        proj = db.scalar(select(Resource).where(Resource.code == "project-portal"))
        hr = db.scalar(select(Resource).where(Resource.code == "hr-portal"))
        assert device and proj and hr
        device.trust_status = DeviceTrustStatus.TRUSTED
        device.trust_score = 95
        device.posture_snapshot = build_simulated_posture(DeviceTrustStatus.TRUSTED)
        db.commit()
        proj_id = str(proj.id)
        hr_id = str(hr.id)

    # Create 2 access requests (project-portal -> ALLOW, hr-portal -> ALLOW)
    r1 = client.post("/api/access/request", json={"resource_id": proj_id}, headers=headers)
    assert r1.status_code == 200
    r2 = client.post("/api/access/request", json={"resource_id": hr_id}, headers=headers)
    assert r2.status_code == 200

    # Filter by resource_id + search + decision
    filtered = client.get(
        f"/api/access/requests?search=HR&decision=ALLOW&resource_id={hr_id}&page=1&page_size=10",
        headers=headers,
    )
    assert filtered.status_code == 200
    body = filtered.json()
    assert body["total"] == 1
    item = body["items"][0]
    assert item["user_email"] == "history.admin@abctech.com"
    assert item["user_name"] == "History Admin"
    assert item["resource_code"] == "hr-portal"
    assert item["resource_name"] == "HR Management Portal"
    assert item["device_name"] is not None


def test_seed_demo_script_is_idempotent(phase02_env) -> None:
    SessionFactory, _ = phase02_env
    with SessionFactory() as db:
        first = seed_demo_environment(
            db,
            admin_email="bootstrap@abctech.com",
            admin_password=STRONG_PASSWORD,
            with_demo_users=True,
        )
        assert first["admin_created"] is True
        assert first["policies_created"] == 3
        assert len(first["demo_accounts_created"]) == 3

        second = seed_demo_environment(
            db,
            admin_email="bootstrap@abctech.com",
            admin_password=STRONG_PASSWORD,
            with_demo_users=True,
        )
        assert second["admin_created"] is False
        assert second["policies_created"] == 0
        assert second["demo_accounts_created"] == []
        assert len(db.scalars(select(AccessPolicy)).all()) == 3
