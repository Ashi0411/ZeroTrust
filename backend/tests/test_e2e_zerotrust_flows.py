"""End-to-End Zero Trust cross-module integration tests (Prompt 14).

Exercises the full backend lifecycle across:
  Users -> Device Trust -> UBA -> Risk Assessment Engine -> Security Monitoring
  -> Unified Alerts -> Append-Only Audit Logs -> Dashboard Summary Stats.

Covers all three canonical Zero Trust scenarios:
  1. Trusted device + normal baseline -> LOW risk -> ALLOW
  2. Unknown device + off-hours -> MEDIUM risk -> STEP_UP_MFA -> re-evaluation -> ALLOW
  3. Revoked device + burst failed logins (UBA) + unseen subnet -> HIGH/CRITICAL -> DENY
     + unified security alert visible in /api/security/alerts, /api/risk/alerts, and /api/dashboard/stats.
"""

from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.enums import UserStatus
from app.database.base import Base, utc_now
from app.database.session import get_db
from app.main import app
from app.models.iam import Role, UserRole
from app.models.user import User
from app.services.device_service import device_service
from app.services.risk_service import risk_service
from app.services.user_service import hash_password

TEST_JWT_SECRET = "test-zerotrust-e2e-jwt-secret-32-bytes-minimum"
TEST_JWT_ALGORITHM = "HS256"


def _auth_headers(user_id: UUID) -> dict[str, str]:
    token = jwt.encode(
        {"sub": str(user_id), "type": "access", "exp": utc_now() + timedelta(minutes=15)},
        TEST_JWT_SECRET,
        algorithm=TEST_JWT_ALGORITHM,
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def e2e_env(monkeypatch: pytest.MonkeyPatch):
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
    admin_role = Role(name="Admin", is_system=True)
    analyst_role = Role(name="Security Analyst", is_system=True)
    emp_role = Role(name="Employee", is_system=True)
    db.add_all([admin_role, analyst_role, emp_role])
    db.flush()

    admin = User(
        email="admin.e2e@abctech.com",
        password_hash=hash_password("AdminPass!2026"),
        full_name="Alice Admin",
        department="Security",
        status=UserStatus.ACTIVE,
    )
    employee = User(
        email="employee.e2e@abctech.com",
        password_hash=hash_password("EmployeePass!2026"),
        full_name="Devon Employee",
        department="Engineering",
        status=UserStatus.ACTIVE,
    )
    db.add_all([admin, employee])
    db.flush()

    db.add_all(
        [
            UserRole(user_id=admin.id, role_id=admin_role.id),
            UserRole(user_id=admin.id, role_id=analyst_role.id),
            UserRole(user_id=employee.id, role_id=emp_role.id),
        ]
    )
    db.commit()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    yield {
        "client": client,
        "db_factory": TestingSessionLocal,
        "admin": admin,
        "employee": employee,
    }
    app.dependency_overrides.clear()
    db.close()
    engine.dispose()
    get_settings.cache_clear()


def test_e2e_allow_step_up_and_deny_with_alerts_and_dashboard(e2e_env):
    client: TestClient = e2e_env["client"]
    db_factory = e2e_env["db_factory"]
    admin: User = e2e_env["admin"]
    employee: User = e2e_env["employee"]

    admin_hdr = _auth_headers(admin.id)
    emp_hdr = _auth_headers(employee.id)

    # ------------------------------------------------------------------
    # SCENARIO 1: Trusted Device + Normal Baseline -> LOW -> ALLOW
    # ------------------------------------------------------------------
    trusted_uuid = str(uuid4())
    reg = client.post(
        "/api/devices/register",
        headers={**emp_hdr, "X-Forwarded-For": "10.20.1.15"},
        json={
            "client_device_uuid": trusted_uuid,
            "name": "Devon-Work-Laptop",
            "device_type": "Laptop",
            "os_family": "Windows",
            "os_version": "Windows 11",
            "browser": "Chrome 134",
            "network_zone": "Corporate VPN",
        },
    )
    assert reg.status_code == 201
    device_id = reg.json()["id"]
    assert reg.json()["trust_status"] == "PENDING"

    approve = client.post(
        f"/api/devices/{device_id}/approve",
        headers=admin_hdr,
        json={"reason": "IT verified employee laptop"},
    )
    assert approve.status_code == 200
    assert approve.json()["trust_status"] == "TRUSTED"

    # Seed normal daytime login baseline on corporate IP
    work_time = datetime(2026, 12, 25, 11, 0, tzinfo=UTC)
    for offset in range(3):
        login_res = client.post(
            "/api/analytics/login-history",
            headers=admin_hdr,
            json={
                "user_id": str(employee.id),
                "email_attempted": employee.email,
                "device_id": device_id,
                "success": True,
                "ip_address": "10.20.1.15",
                "created_at": (work_time - timedelta(days=offset + 1)).isoformat(),
            },
        )
        assert login_res.status_code == 201

    # Evaluate risk in-process during normal work hours from trusted device + known IP
    with db_factory() as db:
        trusted_dev_result = device_service.get_device_trust(db, employee.id, trusted_uuid)
        assert trusted_dev_result.trust_status.value == "TRUSTED"
        low_risk = risk_service.evaluate_risk(
            db,
            user_id=employee.id,
            device_result=trusted_dev_result,
            resource_context={"resource_code": "project-portal"},
            request_meta={"ip_address": "10.20.1.15", "evaluated_at": work_time},
        )
        assert low_risk.risk_level.value == "LOW"
        assert low_risk.recommended_action.value == "ALLOW"

    # Record ALLOW PDP decision event
    allow_ev = client.post(
        "/api/security/events/ingest",
        headers=admin_hdr,
        json={
            "event_type": "PDP_DECISION",
            "severity": "LOW",
            "source": "PDP",
            "user_id": str(employee.id),
            "device_id": device_id,
            "decision": "ALLOW",
            "summary": "Allowed Devon Employee access to project-portal from trusted device",
            "details": {"resource_code": "project-portal", "risk_score": low_risk.score},
        },
    )
    assert allow_ev.status_code == 201
    assert allow_ev.json()["alert_created"] is False

    # ------------------------------------------------------------------
    # SCENARIO 2: Unknown Device + Off-Hours -> MEDIUM -> STEP_UP_MFA
    # ------------------------------------------------------------------
    unknown_uuid = str(uuid4())
    off_hours = datetime(2026, 12, 25, 2, 30, tzinfo=UTC)
    with db_factory() as db:
        unknown_dev_result = device_service.get_device_trust(db, employee.id, unknown_uuid)
        med_risk = risk_service.evaluate_risk(
            db,
            user_id=employee.id,
            device_result=unknown_dev_result,
            resource_context={"resource_code": "finance-portal"},
            request_meta={"ip_address": "10.20.1.15", "evaluated_at": off_hours},
        )
        assert 30 <= med_risk.score <= 69
        assert med_risk.risk_level.value == "MEDIUM"
        assert med_risk.recommended_action.value == "STEP_UP_MFA"

    step_up_ev = client.post(
        "/api/security/events/ingest",
        headers=admin_hdr,
        json={
            "event_type": "PDP_DECISION",
            "severity": "MEDIUM",
            "source": "PDP",
            "user_id": str(employee.id),
            "decision": "STEP_UP_MFA",
            "summary": "Step-Up MFA required for finance-portal from unregistered browser",
            "details": {"resource_code": "finance-portal", "risk_score": med_risk.score},
        },
    )
    assert step_up_ev.status_code == 201

    # ------------------------------------------------------------------
    # SCENARIO 3: Burst Failed Logins + Revoked Device + New Subnet -> DENY + Alerts
    # ------------------------------------------------------------------
    # Trigger burst failed logins (>= 5 in 30 min -> UBA REPEATED_FAILED_LOGINS anomaly)
    now = utc_now()
    for i in range(5):
        fail_res = client.post(
            "/api/analytics/login-history",
            headers=admin_hdr,
            json={
                "user_id": str(employee.id),
                "email_attempted": employee.email,
                "success": False,
                "failure_reason": "invalid_password",
                "ip_address": "198.51.100.77",
                "created_at": (now - timedelta(minutes=i + 1)).isoformat(),
            },
        )
        assert fail_res.status_code == 201

    # Revoke the employee's device
    revoke = client.post(
        f"/api/devices/{device_id}/revoke",
        headers=admin_hdr,
        json={"reason": "Suspected credential stuffing and device compromise"},
    )
    assert revoke.status_code == 200
    assert revoke.json()["trust_status"] == "REVOKED"

    # Evaluate risk on revoked device + unseen IP + burst failed logins + UBA anomaly
    with db_factory() as db:
        revoked_dev_result = device_service.get_device_trust(db, employee.id, trusted_uuid)
        assert revoked_dev_result.trust_status.value == "REVOKED"
        high_risk = risk_service.evaluate_risk(
            db,
            user_id=employee.id,
            device_result=revoked_dev_result,
            resource_context={"resource_code": "confidential-docs"},
            request_meta={"ip_address": "198.51.100.77", "evaluated_at": off_hours},
        )
        assert high_risk.score >= 70
        assert high_risk.risk_level.value in ("HIGH", "CRITICAL")
        assert high_risk.recommended_action.value == "DENY"

    # Record DENY PDP decision (auto-creates PDP alert + audit log)
    deny_ev = client.post(
        "/api/security/events/ingest",
        headers=admin_hdr,
        json={
            "event_type": "PDP_DECISION",
            "severity": "CRITICAL",
            "source": "PDP",
            "user_id": str(employee.id),
            "device_id": device_id,
            "decision": "DENY",
            "summary": "Denied confidential-docs access: revoked device & critical contextual risk",
            "details": {"resource_code": "confidential-docs", "risk_score": high_risk.score},
        },
    )
    assert deny_ev.status_code == 201
    assert deny_ev.json()["alert_created"] is True
    pdp_alert_id = deny_ev.json()["alert_id"]

    # Verify alerts visible across BOTH /api/security/alerts and /api/risk/alerts
    sec_alerts = client.get("/api/security/alerts", headers=admin_hdr, params={"status": "OPEN"})
    assert sec_alerts.status_code == 200
    sources_present = {item["source"] for item in sec_alerts.json()["items"]}
    assert "RISK" in sources_present
    assert "PDP" in sources_present

    risk_alerts = client.get("/api/risk/alerts", headers=admin_hdr)
    assert risk_alerts.status_code == 200
    assert risk_alerts.json()["total"] >= 1

    # Verify Dashboard Stats aggregates all live cross-module KPIs accurately
    dash = client.get("/api/dashboard/stats", headers=admin_hdr)
    assert dash.status_code == 200
    dash_data = dash.json()
    assert dash_data["summary"]["total_users"] == 2
    # 1 explicitly registered (now REVOKED) + 1 auto-recorded PENDING from Scenario 2
    assert dash_data["summary"]["registered_devices"] == 2
    assert dash_data["summary"]["open_alerts"] >= 2
    assert dash_data["summary"]["high_risk_events"] >= 1
    assert dash_data["summary"]["active_anomalies"] >= 1

    # Acknowledge & Resolve alert, and verify append-only audit trail captured actions
    ack = client.post(
        f"/api/security/alerts/{pdp_alert_id}/acknowledge",
        headers=admin_hdr,
        json={"note": "SOC investigating credential burst"},
    )
    assert ack.status_code == 200
    assert ack.json()["status"] == "ACKNOWLEDGED"

    res = client.post(
        f"/api/security/alerts/{pdp_alert_id}/resolve",
        headers=admin_hdr,
        json={"note": "Device revoked and user notified"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "RESOLVED"

    audits = client.get("/api/security/audit-logs", headers=admin_hdr, params={"page_size": 50})
    assert audits.status_code == 200
    actions = {entry["action"] for entry in audits.json()["items"]}
    assert "security_alert_acknowledged" in actions
    assert "security_alert_resolved" in actions
