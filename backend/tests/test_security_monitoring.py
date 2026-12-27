"""Tests for Security Monitoring (`/api/security`), Append-Only Audit Logs, and Dashboard Stats."""

from datetime import timedelta
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.enums import (
    AccessDecision,
    AlertSource,
    AlertStatus,
    DeviceTrustStatus,
    UserStatus,
)
from app.database.base import Base, utc_now
from app.database.models import AuditLog, Device, SecurityAlert, UserSession
from app.database.session import get_db
from app.main import app
from app.models.iam import Role, UserRole
from app.models.user import User
from app.services.device_service import build_simulated_posture
from app.services.monitoring_service import monitoring_service
from app.services.user_service import hash_password

TEST_JWT_SECRET = "test-zerotrust-secmon-jwt-secret-32-bytes-min"
TEST_JWT_ALGORITHM = "HS256"


def _auth_headers(user_id: UUID) -> dict[str, str]:
    token = jwt.encode(
        {"sub": str(user_id), "type": "access", "exp": utc_now() + timedelta(minutes=15)},
        TEST_JWT_SECRET,
        algorithm=TEST_JWT_ALGORITHM,
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def sec_env(monkeypatch: pytest.MonkeyPatch):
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
    manager_role = Role(name="Manager", is_system=True)
    emp_role = Role(name="Employee", is_system=True)
    db.add_all([admin_role, manager_role, emp_role])
    db.flush()

    admin = User(
        email="admin@abctech.com",
        password_hash=hash_password("AdminPass!2026"),
        full_name="Alice Admin",
        department="Security",
        status=UserStatus.ACTIVE,
    )
    manager = User(
        email="manager@abctech.com",
        password_hash=hash_password("ManagerPass!2026"),
        full_name="Bob Manager",
        department="Finance",
        status=UserStatus.ACTIVE,
    )
    emp = User(
        email="emp@abctech.com",
        password_hash=hash_password("EmployeePass!2026"),
        full_name="Cara Employee",
        department="HR",
        status=UserStatus.ACTIVE,
    )
    db.add_all([admin, manager, emp])
    db.flush()

    db.add_all(
        [
            UserRole(user_id=admin.id, role_id=admin_role.id),
            UserRole(user_id=manager.id, role_id=manager_role.id),
            UserRole(user_id=emp.id, role_id=emp_role.id),
        ]
    )

    dev_trusted = Device(
        user_id=admin.id,
        client_device_uuid=str(uuid4()),
        name="WS-SEC-01",
        device_type="Workstation",
        os_family="Windows",
        ip_address="10.24.1.10",
        trust_status=DeviceTrustStatus.TRUSTED,
        trust_score=95,
        posture_snapshot=build_simulated_posture(DeviceTrustStatus.TRUSTED),
    )
    dev_pending = Device(
        user_id=emp.id,
        client_device_uuid=str(uuid4()),
        name="LT-HR-02",
        device_type="Laptop",
        os_family="macOS",
        ip_address="10.24.2.20",
        trust_status=DeviceTrustStatus.PENDING,
        trust_score=45,
        posture_snapshot=build_simulated_posture(DeviceTrustStatus.PENDING),
    )
    db.add_all([dev_trusted, dev_pending])
    db.flush()

    db.add(
        UserSession(
            user_id=admin.id,
            device_id=dev_trusted.id,
            refresh_token_hash="active-admin-session-1",
            ip_address="10.24.1.10",
            expires_at=utc_now() + timedelta(days=7),
        )
    )
    db.commit()

    seeded = {
        "admin_id": admin.id,
        "manager_id": manager.id,
        "emp_id": emp.id,
        "dev_trusted_id": dev_trusted.id,
        "dev_pending_id": dev_pending.id,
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


def test_pdp_decision_recording_alerts_and_audit_immutability(sec_env) -> None:
    client, seeded = sec_env
    admin_headers = _auth_headers(seeded["admin_id"])

    # 1. In-process PDP protocol records ALLOW (event + audit, no alert) and DENY (+ PDP alert)
    with seeded["session_factory"]() as db:
        monitoring_service.record_access_decision(
            db,
            {
                "event_type": "PDP_ACCESS_DECISION",
                "severity": "LOW",
                "source": AlertSource.PDP,
                "user_id": seeded["emp_id"],
                "device_id": seeded["dev_trusted_id"],
                "decision": AccessDecision.ALLOW,
                "summary": "Allowed HR portal read on trusted device",
            },
        )
        monitoring_service.record_access_decision(
            db,
            {
                "event_type": "PDP_ACCESS_DECISION",
                "severity": "HIGH",
                "source": AlertSource.PDP,
                "user_id": seeded["emp_id"],
                "device_id": seeded["dev_pending_id"],
                "decision": AccessDecision.DENY,
                "summary": "Denied finance portal access from pending device",
            },
        )

    # 2. REST ingest endpoint for STEP_UP_MFA / policy changes
    ingest_resp = client.post(
        "/api/security/events/ingest",
        headers=admin_headers,
        json={
            "event_type": "POLICY_UPDATED",
            "severity": "MEDIUM",
            "source": "PDP",
            "user_id": str(seeded["admin_id"]),
            "decision": "STEP_UP_MFA",
            "summary": "Finance portal policy updated to require step-up MFA",
            "details": {"policy_name": "Finance Strict Gate"},
        },
    )
    assert ingest_resp.status_code == 201
    event_id = ingest_resp.json()["event"]["id"]
    assert ingest_resp.json()["audit_log_id"] is not None
    assert ingest_resp.json()["alert_created"] is False

    # 3. Event listing, filtering, and detail retrieval
    deny_events = client.get(
        "/api/security/events",
        headers=admin_headers,
        params={"decision": "DENY"},
    )
    assert deny_events.status_code == 200
    assert deny_events.json()["total"] == 1

    detail_resp = client.get(f"/api/security/events/{event_id}", headers=admin_headers)
    assert detail_resp.status_code == 200
    assert detail_resp.json()["event_type"] == "POLICY_UPDATED"

    # 4. Unified alerts listing, acknowledge, and resolve lifecycle
    alerts_resp = client.get("/api/security/alerts", headers=admin_headers, params={"source": "PDP"})
    assert alerts_resp.status_code == 200
    assert alerts_resp.json()["total"] == 1
    alert_id = alerts_resp.json()["items"][0]["id"]
    assert alerts_resp.json()["items"][0]["status"] == "OPEN"

    ack_resp = client.post(
        f"/api/security/alerts/{alert_id}/acknowledge",
        headers=admin_headers,
        json={"note": "Investigating finance deny"},
    )
    assert ack_resp.status_code == 200
    assert ack_resp.json()["status"] == "ACKNOWLEDGED"

    res_resp = client.post(
        f"/api/security/alerts/{alert_id}/resolve",
        headers=admin_headers,
        json={"note": "Confirmed device pending approval"},
    )
    assert res_resp.status_code == 200
    assert res_resp.json()["status"] == "RESOLVED"
    assert res_resp.json()["resolved_at"] is not None

    # Cannot re-acknowledge resolved alert -> 409
    assert (
        client.post(f"/api/security/alerts/{alert_id}/acknowledge", headers=admin_headers).status_code
        == 409
    )

    # 5. Append-only audit logs: readable via GET, strictly immutable (no DELETE/PATCH/PUT)
    audit_resp = client.get("/api/security/audit-logs", headers=admin_headers)
    assert audit_resp.status_code == 200
    assert audit_resp.json()["total"] >= 5
    audit_id = audit_resp.json()["items"][0]["id"]

    assert client.delete("/api/security/audit-logs", headers=admin_headers).status_code == 405
    assert client.patch("/api/security/audit-logs", headers=admin_headers, json={}).status_code == 405
    assert client.delete(f"/api/security/audit-logs/{audit_id}", headers=admin_headers).status_code == 404
    assert (
        client.patch(f"/api/security/audit-logs/{audit_id}", headers=admin_headers, json={}).status_code
        == 404
    )

    # Verify cross-module audit wiring: approving a device writes an append-only audit log
    approve_resp = client.post(
        f"/api/devices/{seeded['dev_pending_id']}/approve",
        headers=admin_headers,
        json={"reason": "Verified MDM"},
    )
    assert approve_resp.status_code == 200
    with seeded["session_factory"]() as db:
        actions = list(db.scalars(select(AuditLog.action)).all())
        assert "device_approved" in actions


def test_dashboard_stats_accuracy_and_authorization(sec_env) -> None:
    client, seeded = sec_env
    admin_headers = _auth_headers(seeded["admin_id"])
    manager_headers = _auth_headers(seeded["manager_id"])
    emp_headers = _auth_headers(seeded["emp_id"])

    # Seed one high-risk event + open alert to verify live KPI counts
    with seeded["session_factory"]() as db:
        monitoring_service.record_access_decision(
            db,
            {
                "event_type": "PDP_ACCESS_DECISION",
                "severity": "CRITICAL",
                "source": AlertSource.PDP,
                "user_id": seeded["emp_id"],
                "decision": AccessDecision.DENY,
                "summary": "Critical policy violation on vault",
            },
        )
        db.add(
            SecurityAlert(
                source=AlertSource.AUTH,
                severity="HIGH",
                status=AlertStatus.OPEN,
                title="Multiple auth failures",
                description="Auth source alert",
                user_id=seeded["emp_id"],
            )
        )
        db.commit()

    # Admin and Manager can read /api/dashboard/stats
    stats_resp = client.get("/api/dashboard/stats", headers=admin_headers)
    assert stats_resp.status_code == 200
    body = stats_resp.json()

    summary = body["summary"]
    assert summary["total_users"] == 3
    assert summary["active_users"] == 3
    assert summary["registered_devices"] == 2
    assert summary["trusted_devices"] == 1
    assert summary["trusted_device_percent"] == 50
    assert summary["active_sessions"] == 1
    assert summary["high_risk_events"] == 1
    assert summary["open_alerts"] == 2
    assert summary["critical_alerts"] == 1

    assert set(body["activity"].keys()) == {"24h", "7d", "30d"}
    assert len(body["risk_distribution"]) == 4
    assert len(body["device_trust"]) == 4
    assert len(body["alerts_by_source"]) == 4
    assert len(body["recent_events"]) == 1
    assert len(body["watched_devices"]) == 2
    # Watched devices sorted lowest trust score first
    assert body["watched_devices"][0]["name"] == "LT-HR-02"

    # Manager allowed dashboard stats, but denied /api/security/*
    assert client.get("/api/dashboard/stats", headers=manager_headers).status_code == 200
    assert client.get("/api/security/events", headers=manager_headers).status_code == 403
    assert client.get("/api/security/audit-logs", headers=manager_headers).status_code == 403

    # Employee denied both dashboard stats and security monitoring; unauthenticated -> 401
    assert client.get("/api/dashboard/stats", headers=emp_headers).status_code == 403
    assert client.get("/api/security/alerts", headers=emp_headers).status_code == 403
    assert client.get("/api/dashboard/stats").status_code == 401
    assert client.get("/api/security/events").status_code == 401
