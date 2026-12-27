"""Tests for User Behaviour Analytics (`/api/analytics`), anomaly rules, and Risk Engine linkage."""

from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.enums import AlertSource, DeviceTrustStatus, ResourceSensitivity, UserStatus
from app.database.base import Base, utc_now
from app.database.models import AuditLog, Device, Resource, SecurityAlert
from app.database.session import get_db
from app.main import app
from app.models.iam import Role, UserRole
from app.models.user import User
from app.services.analytics_service import analytics_service
from app.services.device_service import build_simulated_posture
from app.services.user_service import hash_password

TEST_JWT_SECRET = "test-zerotrust-uba-jwt-secret-32-bytes-minimum"
TEST_JWT_ALGORITHM = "HS256"


def _auth_headers(user_id: UUID) -> dict[str, str]:
    token = jwt.encode(
        {"sub": str(user_id), "type": "access", "exp": utc_now() + timedelta(minutes=15)},
        TEST_JWT_SECRET,
        algorithm=TEST_JWT_ALGORITHM,
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def uba_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("JWT_SECRET_KEY", TEST_JWT_SECRET)
    monkeypatch.setenv("JWT_ALGORITHM", TEST_JWT_ALGORITHM)
    get_settings.cache_clear()

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db: Session = TestingSessionLocal()
    analyst_role = Role(name="Security Analyst", is_system=True)
    emp_role = Role(name="Employee", is_system=True)
    db.add_all([analyst_role, emp_role])
    db.flush()

    analyst = User(
        email="analyst@abctech.com",
        password_hash=hash_password("AnalystPass!2026"),
        full_name="Sam Analyst",
        department="Security",
        status=UserStatus.ACTIVE,
    )
    emp = User(
        email="nadia@abctech.com",
        password_hash=hash_password("EmployeePass!2026"),
        full_name="Nadia Okonkwo",
        department="Finance",
        status=UserStatus.ACTIVE,
    )
    db.add_all([analyst, emp])
    db.flush()

    db.add_all(
        [
            UserRole(user_id=analyst.id, role_id=analyst_role.id),
            UserRole(user_id=emp.id, role_id=emp_role.id),
        ]
    )

    pending_device = Device(
        user_id=emp.id,
        client_device_uuid=str(uuid4()),
        name="NEW-LAPTOP-99",
        device_type="Laptop",
        os_family="Windows",
        ip_address="10.24.10.20",
        trust_status=DeviceTrustStatus.PENDING,
        trust_score=45,
        posture_snapshot=build_simulated_posture(DeviceTrustStatus.PENDING),
    )
    finance_resource = Resource(
        code="finance-portal",
        name="Finance Management Portal",
        department="Finance",
        sensitivity=ResourceSensitivity.CRITICAL,
        required_permission="resource:finance:access",
        min_device_trust=DeviceTrustStatus.TRUSTED,
    )
    db.add_all([pending_device, finance_resource])
    db.commit()

    seeded = {
        "analyst_id": analyst.id,
        "emp_id": emp.id,
        "pending_device_id": pending_device.id,
        "session_factory": TestingSessionLocal,
    }
    db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client, seeded

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    get_settings.cache_clear()


def test_login_history_filtering_and_login_anomaly_rules(uba_env) -> None:
    client, seeded = uba_env
    headers = _auth_headers(seeded["analyst_id"])
    now = utc_now()
    workday_hour = now.replace(hour=10, minute=0, second=0, microsecond=0)

    # Establish 3 normal baseline logins at 10:00 UTC from 10.24.10.x
    for i in range(3):
        resp = client.post(
            "/api/analytics/login-history",
            headers=headers,
            json={
                "user_id": str(seeded["emp_id"]),
                "email_attempted": "nadia@abctech.com",
                "success": True,
                "ip_address": f"10.24.10.{10 + i}",
                "created_at": (workday_hour - timedelta(days=i + 1)).isoformat(),
            },
        )
        assert resp.status_code == 201
        assert resp.json()["anomalies_triggered"] == []

    # 1. Off-hours (02:00 UTC) + unseen IP subnet -> triggers UNUSUAL_LOGIN_TIME & UNUSUAL_LOCATION
    off_hours = now.replace(hour=2, minute=15, second=0, microsecond=0)
    odd_login = client.post(
        "/api/analytics/login-history",
        headers=headers,
        json={
            "user_id": str(seeded["emp_id"]),
            "email_attempted": "nadia@abctech.com",
            "success": True,
            "ip_address": "203.0.113.55",
            "created_at": off_hours.isoformat(),
        },
    )
    assert odd_login.status_code == 201
    triggered_types = {a["anomaly_type"] for a in odd_login.json()["anomalies_triggered"]}
    assert "UNUSUAL_LOGIN_TIME" in triggered_types
    assert "UNUSUAL_LOCATION" in triggered_types

    # 2. Burst of 5 failed logins within 30 minutes -> triggers REPEATED_FAILED_LOGINS + UBA alert
    burst_triggered = []
    for i in range(5):
        fail_resp = client.post(
            "/api/analytics/login-history",
            headers=headers,
            json={
                "user_id": str(seeded["emp_id"]),
                "email_attempted": "nadia@abctech.com",
                "success": False,
                "failure_reason": "invalid_password",
                "ip_address": "10.24.10.12",
                "created_at": (now - timedelta(minutes=5 - i)).isoformat(),
            },
        )
        assert fail_resp.status_code == 201
        burst_triggered.extend(fail_resp.json()["anomalies_triggered"])

    assert any(a["anomaly_type"] == "REPEATED_FAILED_LOGINS" for a in burst_triggered)

    # Filter login history by success=false & IP
    failed_list = client.get(
        "/api/analytics/login-history",
        headers=headers,
        params={"success": "false", "ip_address": "10.24.10.12"},
    )
    assert failed_list.status_code == 200
    assert failed_list.json()["total"] == 5

    # Unified security_alerts contains UBA alerts
    with seeded["session_factory"]() as db:
        uba_alerts = list(
            db.scalars(select(SecurityAlert).where(SecurityAlert.source == AlertSource.UBA)).all()
        )
        assert len(uba_alerts) >= 2


def test_activity_rules_risk_engine_linkage_profile_and_trends(uba_env) -> None:
    client, seeded = uba_env
    headers = _auth_headers(seeded["analyst_id"])
    now = utc_now()

    # 1. Sensitive resource access from PENDING/new device -> triggers NEW_DEVICE_SENSITIVE_ACCESS
    sens_resp = client.post(
        "/api/analytics/activities",
        headers=headers,
        json={
            "user_id": str(seeded["emp_id"]),
            "device_id": str(seeded["pending_device_id"]),
            "action": "RESOURCE_ACCESS",
            "resource_code": "finance-portal",
            "outcome": "STEP_UP_MFA",
            "ip_address": "10.24.10.20",
            "created_at": now.isoformat(),
        },
    )
    assert sens_resp.status_code == 201
    assert any(
        a["anomaly_type"] == "NEW_DEVICE_SENSITIVE_ACCESS"
        for a in sens_resp.json()["anomalies_triggered"]
    )

    # 2. Rapid burst (9 more -> 10 total in 10 min) -> triggers ABNORMAL_ACCESS_FREQUENCY
    freq_triggered = []
    for i in range(9):
        act_resp = client.post(
            "/api/analytics/activities",
            headers=headers,
            json={
                "user_id": str(seeded["emp_id"]),
                "action": "DOCUMENT_READ",
                "resource_code": "wiki-internal",
                "outcome": "ALLOW",
                "created_at": (now + timedelta(seconds=i + 1)).isoformat(),
            },
        )
        assert act_resp.status_code == 201
        freq_triggered.extend(act_resp.json()["anomalies_triggered"])
    assert any(a["anomaly_type"] == "ABNORMAL_ACCESS_FREQUENCY" for a in freq_triggered)

    # 3. Live UBA signal flows into Risk Assessment Engine (+15 abnormal_activity)
    with seeded["session_factory"]() as db:
        flags = analytics_service.get_anomaly_flags(db, seeded["emp_id"], window_minutes=60)
        assert flags.has_abnormal_activity is True
        assert "NEW_DEVICE_SENSITIVE_ACCESS" in flags.flags

    risk_resp = client.post(
        "/api/risk/evaluate",
        headers=headers,
        json={
            "user_id": str(seeded["emp_id"]),
            "device_id": str(seeded["pending_device_id"]),
            "ip_address": "10.24.10.20",
            "evaluated_at": datetime(2026, 12, 25, 11, 0, 0, tzinfo=UTC).isoformat(),
        },
    )
    assert risk_resp.status_code == 201
    abnormal_factor = next(
        f for f in risk_resp.json()["factors"] if f["id"] == "abnormal_activity"
    )
    assert abnormal_factor["triggered"] is True
    assert abnormal_factor["contribution"] == 15

    # 4. Activity listing filter, anomaly resolution (+ audit log), profile & trends
    act_list = client.get(
        "/api/analytics/activities",
        headers=headers,
        params={"action": "DOCUMENT_READ"},
    )
    assert act_list.status_code == 200
    assert act_list.json()["total"] == 9

    anomalies_resp = client.get(
        "/api/analytics/anomalies",
        headers=headers,
        params={"resolved": "false"},
    )
    assert anomalies_resp.status_code == 200
    assert anomalies_resp.json()["total"] == 2
    first_anomaly_id = anomalies_resp.json()["items"][0]["id"]

    resolve_resp = client.post(
        f"/api/analytics/anomalies/{first_anomaly_id}/resolve",
        headers=headers,
    )
    assert resolve_resp.status_code == 200
    assert resolve_resp.json()["resolved_at"] is not None

    with seeded["session_factory"]() as db:
        audit_actions = list(db.scalars(select(AuditLog.action)).all())
        assert "uba_anomaly_resolved" in audit_actions

    profile_resp = client.get(f"/api/analytics/users/{seeded['emp_id']}/profile", headers=headers)
    assert profile_resp.status_code == 200
    assert profile_resp.json()["baseline"]["total_activities"] == 10
    assert profile_resp.json()["active_anomalies_count"] == 1

    trends_resp = client.get("/api/analytics/trends", headers=headers, params={"window": "7d"})
    assert trends_resp.status_code == 200
    assert trends_resp.json()["total_anomalies"] == 2
    assert len(trends_resp.json()["hourly_activity"]) == 12


def test_analytics_authorization(uba_env) -> None:
    client, seeded = uba_env
    emp_headers = _auth_headers(seeded["emp_id"])

    assert client.get("/api/analytics/activities").status_code == 401
    assert client.get("/api/analytics/activities", headers=emp_headers).status_code == 403
    assert client.get("/api/analytics/login-history", headers=emp_headers).status_code == 403
    assert client.get("/api/analytics/anomalies", headers=emp_headers).status_code == 403
    assert client.get("/api/analytics/trends", headers=emp_headers).status_code == 403
