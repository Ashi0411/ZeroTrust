"""Comprehensive tests for Device Trust Management (`/api/devices`) and PDP protocol."""

from datetime import timedelta
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.enums import DeviceTrustStatus, UserStatus
from app.database.base import Base, utc_now
from app.database.models import Device, SecurityEvent, UserSession
from app.database.session import get_db
from app.main import app
from app.models.iam import Role, UserRole
from app.models.user import User
from app.services.device_service import device_service
from app.services.user_service import hash_password

TEST_JWT_SECRET = "test-zerotrust-device-jwt-secret-32-bytes-min"
TEST_JWT_ALGORITHM = "HS256"


def _auth_headers(user_id: UUID) -> dict[str, str]:
    token = jwt.encode(
        {"sub": str(user_id), "type": "access", "exp": utc_now() + timedelta(minutes=15)},
        TEST_JWT_SECRET,
        algorithm=TEST_JWT_ALGORITHM,
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def device_env(monkeypatch: pytest.MonkeyPatch):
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

    admin_user = User(
        email="admin@abctech.com",
        password_hash=hash_password("AdminPass!2026"),
        full_name="Alice Admin",
        department="Security",
        status=UserStatus.ACTIVE,
    )
    analyst_user = User(
        email="analyst@abctech.com",
        password_hash=hash_password("AnalystPass!2026"),
        full_name="Sam Analyst",
        department="Security",
        status=UserStatus.ACTIVE,
    )
    emp_one = User(
        email="emp1@abctech.com",
        password_hash=hash_password("EmployeePass!1"),
        full_name="Cara Employee",
        department="HR",
        status=UserStatus.ACTIVE,
    )
    emp_two = User(
        email="emp2@abctech.com",
        password_hash=hash_password("EmployeePass!2"),
        full_name="David Employee",
        department="Finance",
        status=UserStatus.ACTIVE,
    )
    db.add_all([admin_user, analyst_user, emp_one, emp_two])
    db.flush()

    db.add_all(
        [
            UserRole(user_id=admin_user.id, role_id=admin_role.id),
            UserRole(user_id=analyst_user.id, role_id=analyst_role.id),
            UserRole(user_id=emp_one.id, role_id=emp_role.id),
            UserRole(user_id=emp_two.id, role_id=emp_role.id),
        ]
    )
    db.commit()

    seeded = {
        "admin_id": admin_user.id,
        "analyst_id": analyst_user.id,
        "emp1_id": emp_one.id,
        "emp2_id": emp_two.id,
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


def test_device_registration_lifecycle_and_simulated_posture(device_env) -> None:
    client, seeded = device_env
    emp_headers = _auth_headers(seeded["emp1_id"])
    admin_headers = _auth_headers(seeded["admin_id"])
    client_uuid = str(uuid4())

    # Register device -> always starts PENDING with simulated posture explicitly flagged
    reg_resp = client.post(
        "/api/devices/register",
        headers={**emp_headers, "X-Device-Id": client_uuid, "X-Forwarded-For": "10.24.10.50"},
        json={
            "name": "LT-HR-01",
            "device_type": "Laptop",
            "os_family": "Windows",
            "os_version": "Windows 11",
            "browser": "Chrome 131",
        },
    )
    assert reg_resp.status_code == 201
    device = reg_resp.json()
    assert device["trust_status"] == "PENDING"
    assert device["trust_score"] == 45
    assert device["is_simulated_posture"] is True
    assert device["posture_snapshot"]["is_simulated"] is True
    assert "Web-only limitation" in device["posture_snapshot"]["disclaimer"]
    assert device["ip_address"] == "10.24.10.50"

    device_id = device["id"]

    # Re-registering same device updates metadata but never self-approves
    rereg_resp = client.post(
        "/api/devices/register",
        headers={**emp_headers, "X-Device-Id": client_uuid},
        json={"name": "LT-HR-01-Renamed", "os_family": "Windows", "browser": "Edge 131"},
    )
    assert rereg_resp.status_code == 201
    assert rereg_resp.json()["id"] == device_id
    assert rereg_resp.json()["trust_status"] == "PENDING"
    assert rereg_resp.json()["name"] == "LT-HR-01-Renamed"

    # Admin approves device -> TRUSTED + verification history
    approve_resp = client.post(
        f"/api/devices/{device_id}/approve",
        headers=admin_headers,
        json={"reason": "Verified employee workstation"},
    )
    assert approve_resp.status_code == 200
    approved = approve_resp.json()
    assert approved["trust_status"] == "TRUSTED"
    assert approved["trust_score"] == 90
    assert len(approved["verification_history"]) == 2
    assert approved["verification_history"][0]["new_status"] == "TRUSTED"

    # Heartbeat updates browser/last_seen_at without modifying trust_status
    hb_resp = client.post(
        f"/api/devices/{device_id}/heartbeat",
        headers={**emp_headers, "X-Forwarded-For": "10.24.10.55"},
        json={"browser": "Edge 132"},
    )
    assert hb_resp.status_code == 200
    assert hb_resp.json()["browser"] == "Edge 132"
    assert hb_resp.json()["trust_status"] == "TRUSTED"

    # Analyst marks untrusted -> UNTRUSTED
    analyst_headers = _auth_headers(seeded["analyst_id"])
    untrust_resp = client.post(
        f"/api/devices/{device_id}/untrust",
        headers=analyst_headers,
        json={"reason": "Suspicious posture drift"},
    )
    assert untrust_resp.status_code == 200
    assert untrust_resp.json()["trust_status"] == "UNTRUSTED"
    assert untrust_resp.json()["trust_score"] == 35

    # Attach active session bound to device, then revoke device
    with seeded["session_factory"]() as db:
        session_row = UserSession(
            user_id=seeded["emp1_id"],
            device_id=UUID(device_id),
            refresh_token_hash="device-bound-refresh-token",
            expires_at=utc_now() + timedelta(days=7),
        )
        db.add(session_row)
        db.commit()
        session_id = session_row.id

    revoke_resp = client.post(
        f"/api/devices/{device_id}/revoke",
        headers=admin_headers,
        json={"reason": "Lost laptop reported"},
    )
    assert revoke_resp.status_code == 200
    revoked = revoke_resp.json()
    assert revoked["trust_status"] == "REVOKED"
    assert revoked["trust_score"] == 0

    # Verify session invalidated and DEVICE_REVOKED SecurityEvent emitted
    with seeded["session_factory"]() as db:
        sess = db.get(UserSession, session_id)
        assert sess is not None and sess.revoked_at is not None
        events = list(
            db.scalars(select(SecurityEvent).where(SecurityEvent.event_type == "DEVICE_REVOKED")).all()
        )
        assert len(events) == 1

    # Revoked device cannot heartbeat or self re-register
    revoked_hb = client.post(
        f"/api/devices/{device_id}/heartbeat",
        headers=emp_headers,
        json={"browser": "Chrome"},
    )
    assert revoked_hb.status_code == 403
    assert (
        client.post(
            "/api/devices/register",
            headers={**emp_headers, "X-Device-Id": client_uuid},
            json={"name": "Try Bypass"},
        ).status_code
        == 403
    )


def test_device_rejects_tampered_client_trust_payloads(device_env) -> None:
    client, seeded = device_env
    emp_headers = _auth_headers(seeded["emp1_id"])

    # Attempting to self-assign trust_status or trust_score on registration -> 422
    tampered_reg = client.post(
        "/api/devices/register",
        headers=emp_headers,
        json={
            "client_device_uuid": str(uuid4()),
            "name": "Tampered Device",
            "trust_status": "TRUSTED",
            "trust_score": 100,
        },
    )
    assert tampered_reg.status_code == 422
    assert tampered_reg.json()["error"]["code"] == "VALIDATION_ERROR"

    # Register legitimately first, then attempt tampered heartbeat -> 422
    valid_reg = client.post(
        "/api/devices/register",
        headers=emp_headers,
        json={"client_device_uuid": str(uuid4()), "name": "Legit Device"},
    )
    device_id = valid_reg.json()["id"]

    tampered_hb = client.post(
        f"/api/devices/{device_id}/heartbeat",
        headers=emp_headers,
        json={"browser": "Chrome", "trust_status": "TRUSTED"},
    )
    assert tampered_hb.status_code == 422


def test_device_inventory_filtering_isolation_and_authorization(device_env) -> None:
    client, seeded = device_env
    emp1_headers = _auth_headers(seeded["emp1_id"])
    emp2_headers = _auth_headers(seeded["emp2_id"])
    admin_headers = _auth_headers(seeded["admin_id"])

    d1 = client.post(
        "/api/devices/register",
        headers=emp1_headers,
        json={"client_device_uuid": str(uuid4()), "name": "MB-HR-01", "os_family": "macOS"},
    ).json()
    d2 = client.post(
        "/api/devices/register",
        headers=emp2_headers,
        json={"client_device_uuid": str(uuid4()), "name": "LT-FIN-02", "os_family": "Windows"},
    ).json()
    client.post(f"/api/devices/{d1['id']}/approve", headers=admin_headers)

    # Employee 1 only sees their own device; cannot inspect or mutate Employee 2's device
    emp1_list = client.get("/api/devices", headers=emp1_headers)
    assert emp1_list.status_code == 200
    assert emp1_list.json()["total"] == 1
    assert emp1_list.json()["items"][0]["id"] == d1["id"]

    assert client.get(f"/api/devices/{d2['id']}", headers=emp1_headers).status_code == 403
    assert client.post(f"/api/devices/{d2['id']}/approve", headers=emp1_headers).status_code == 403
    assert client.post(f"/api/devices/{d2['id']}/revoke", headers=emp1_headers).status_code == 403
    assert client.get("/api/devices").status_code == 401

    # Admin sees all and filters by trust_status and os_family
    admin_trusted = client.get("/api/devices", headers=admin_headers, params={"trust_status": "TRUSTED"})
    assert admin_trusted.status_code == 200
    assert admin_trusted.json()["total"] == 1
    assert admin_trusted.json()["items"][0]["name"] == "MB-HR-01"

    admin_win = client.get("/api/devices", headers=admin_headers, params={"os_family": "windows"})
    assert admin_win.status_code == 200
    assert admin_win.json()["total"] == 1
    assert admin_win.json()["items"][0]["name"] == "LT-FIN-02"


def test_pdp_in_process_trust_lookup_and_rest_lookup(device_env) -> None:
    client, seeded = device_env
    admin_headers = _auth_headers(seeded["admin_id"])
    emp1_headers = _auth_headers(seeded["emp1_id"])
    unseen_uuid = str(uuid4())

    # REST trust-lookup is read-only (does not auto-create) and forbidden for Employees
    assert (
        client.get(
            "/api/devices/trust-lookup",
            headers=emp1_headers,
            params={"user_id": str(seeded["emp1_id"]), "client_device_uuid": unseen_uuid},
        ).status_code
        == 403
    )

    lookup_before = client.get(
        "/api/devices/trust-lookup",
        headers=admin_headers,
        params={"user_id": str(seeded["emp1_id"]), "client_device_uuid": unseen_uuid},
    )
    assert lookup_before.status_code == 200
    assert lookup_before.json()["device_id"] is None
    assert lookup_before.json()["trust_status"] == "UNTRUSTED"

    # In-process PDP call auto-records unknown device as PENDING (never TRUSTED)
    with seeded["session_factory"]() as db:
        missing_res = device_service.get_device_trust(db, seeded["emp1_id"], None)
        assert missing_res.trust_status == DeviceTrustStatus.UNTRUSTED
        assert missing_res.trust_score == 0

        pdp_res = device_service.get_device_trust(
            db,
            seeded["emp1_id"],
            unseen_uuid,
            ip_address="10.24.5.12",
            user_agent="Mozilla/5.0 (Windows NT 10.0) Chrome/131.0",
        )
        assert pdp_res.device_id is not None
        assert pdp_res.trust_status == DeviceTrustStatus.PENDING
        assert pdp_res.is_simulated_posture is True
        persisted = db.get(Device, pdp_res.device_id)
        assert persisted is not None and persisted.os_family == "Windows"

    # REST trust-lookup now sees the PENDING device
    lookup_after = client.get(
        "/api/devices/trust-lookup",
        headers=admin_headers,
        params={"user_id": str(seeded["emp1_id"]), "client_device_uuid": unseen_uuid},
    )
    assert lookup_after.status_code == 200
    assert lookup_after.json()["trust_status"] == "PENDING"
