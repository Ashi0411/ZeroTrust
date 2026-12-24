"""Comprehensive tests for Risk Assessment Engine (`/api/risk`), PDP protocol, and RISK alerts."""

from datetime import UTC, datetime, timedelta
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
    RiskLevel,
    UserStatus,
)
from app.database.base import Base, utc_now
from app.database.models import Device, SecurityAlert, UserSession
from app.database.session import get_db
from app.main import app
from app.models.iam import Role, UserRole
from app.models.user import User
from app.services.device_service import build_simulated_posture
from app.services.integrations import AnomalySummary, DeviceTrustResult
from app.services.risk_service import RiskAssessmentService, risk_service
from app.services.user_service import hash_password

TEST_JWT_SECRET = "test-zerotrust-risk-jwt-secret-32-bytes-minimum"
TEST_JWT_ALGORITHM = "HS256"


def _auth_headers(user_id: UUID) -> dict[str, str]:
    token = jwt.encode(
        {"sub": str(user_id), "type": "access", "exp": utc_now() + timedelta(minutes=15)},
        TEST_JWT_SECRET,
        algorithm=TEST_JWT_ALGORITHM,
    )
    return {"Authorization": f"Bearer {token}"}


class _StubAbnormalUBA:
    """Deterministic UBA stub to verify `abnormal_activity` (+15) integration."""

    def get_anomaly_flags(self, db: Session, user_id: UUID, window_minutes: int = 60) -> AnomalySummary:
        return AnomalySummary(
            active_count=2,
            max_severity="HIGH",
            has_abnormal_activity=True,
            flags=["UNUSUAL_FILE_ACCESS", "ABNORMAL_ACCESS_FREQUENCY"],
        )


@pytest.fixture()
def risk_env(monkeypatch: pytest.MonkeyPatch):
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
    emp_user = User(
        email="mira.chen@abctech.com",
        password_hash=hash_password("EmployeePass!2026"),
        full_name="Mira Chen",
        department="Finance",
        status=UserStatus.ACTIVE,
        failed_login_attempts=0,
    )
    db.add_all([admin_user, analyst_user, emp_user])
    db.flush()

    db.add_all(
        [
            UserRole(user_id=admin_user.id, role_id=admin_role.id),
            UserRole(user_id=analyst_user.id, role_id=analyst_role.id),
            UserRole(user_id=emp_user.id, role_id=emp_role.id),
        ]
    )

    # Seed a baseline trusted device & corporate IP session for Mira
    trusted_device = Device(
        user_id=emp_user.id,
        client_device_uuid=str(uuid4()),
        name="LT-FIN-0142",
        device_type="Laptop",
        os_family="Windows",
        ip_address="10.24.18.104",
        trust_status=DeviceTrustStatus.TRUSTED,
        trust_score=92,
        posture_snapshot=build_simulated_posture(DeviceTrustStatus.TRUSTED),
    )
    revoked_device = Device(
        user_id=emp_user.id,
        client_device_uuid=str(uuid4()),
        name="OLD-UNMANAGED-09",
        device_type="Laptop",
        os_family="Linux",
        ip_address="198.51.100.44",
        trust_status=DeviceTrustStatus.REVOKED,
        trust_score=0,
        posture_snapshot=build_simulated_posture(DeviceTrustStatus.REVOKED),
    )
    db.add_all([trusted_device, revoked_device])
    db.flush()

    db.add(
        UserSession(
            user_id=emp_user.id,
            device_id=trusted_device.id,
            refresh_token_hash="baseline-session-hash",
            ip_address="10.24.18.104",
            expires_at=utc_now() + timedelta(days=7),
        )
    )
    db.commit()

    seeded = {
        "admin_id": admin_user.id,
        "analyst_id": analyst_user.id,
        "emp_id": emp_user.id,
        "trusted_device_id": trusted_device.id,
        "trusted_device_uuid": trusted_device.client_device_uuid,
        "revoked_device_id": revoked_device.id,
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


def test_risk_scoring_low_medium_high_and_critical_scenarios(risk_env) -> None:
    client, seeded = risk_env
    analyst_headers = _auth_headers(seeded["analyst_id"])
    business_time = datetime(2026, 12, 25, 11, 0, 0, tzinfo=UTC).isoformat()
    off_hours_time = datetime(2026, 12, 25, 2, 15, 0, tzinfo=UTC).isoformat()

    # 1. LOW risk (0/100 -> ALLOW, no alert): trusted device, known subnet, business hours, 0 failed logins
    low_resp = client.post(
        "/api/risk/evaluate",
        headers=analyst_headers,
        json={
            "user_id": str(seeded["emp_id"]),
            "device_id": str(seeded["trusted_device_id"]),
            "ip_address": "10.24.18.120",
            "evaluated_at": business_time,
        },
    )
    assert low_resp.status_code == 201
    low = low_resp.json()
    assert low["score"] == 0
    assert low["risk_level"] == "LOW"
    assert low["recommended_action"] == "ALLOW"
    assert low["alert_created"] is False
    assert low["alert_id"] is None

    # 2. MEDIUM risk (30/100 -> STEP_UP_MFA, no alert): trusted device, unseen IP (+20), off-hours (+10)
    med_resp = client.post(
        "/api/risk/evaluate",
        headers=analyst_headers,
        json={
            "user_id": str(seeded["emp_id"]),
            "device_id": str(seeded["trusted_device_id"]),
            "ip_address": "203.0.113.45",
            "evaluated_at": off_hours_time,
        },
    )
    assert med_resp.status_code == 201
    med = med_resp.json()
    assert med["score"] == 30
    assert med["risk_level"] == "MEDIUM"
    assert med["recommended_action"] == "STEP_UP_MFA"
    assert med["alert_created"] is False
    triggered_ids = {f["id"] for f in med["factors"] if f["triggered"]}
    assert triggered_ids == {"unusual_location", "unusual_time"}

    # 3. HIGH risk (85/100 -> DENY, unified RISK alert created):
    #    revoked device (+25 unknown + 10 posture), unseen IP (+20),
    #    6 failed logins (+20), off-hours (+10) = 85
    with seeded["session_factory"]() as db:
        emp = db.get(User, seeded["emp_id"])
        assert emp is not None
        emp.failed_login_attempts = 6
        db.commit()

    high_resp = client.post(
        "/api/risk/evaluate",
        headers=analyst_headers,
        json={
            "user_id": str(seeded["emp_id"]),
            "device_id": str(seeded["revoked_device_id"]),
            "ip_address": "203.0.113.99",
            "evaluated_at": off_hours_time,
            "resource_code": "finance-portal",
        },
    )
    assert high_resp.status_code == 201
    high = high_resp.json()
    assert high["score"] == 85
    assert high["risk_level"] == "HIGH"
    assert high["recommended_action"] == "DENY"
    assert high["alert_created"] is True
    assert high["alert_id"] is not None

    # 4. CRITICAL risk (100/100 -> DENY) via in-process PDP protocol with UBA anomaly (+15)
    with seeded["session_factory"]() as db:
        pdp_engine = RiskAssessmentService(analytics_service=_StubAbnormalUBA())
        pdp_result = pdp_engine.evaluate_risk(
            db,
            user_id=seeded["emp_id"],
            device_result=DeviceTrustResult(
                device_id=seeded["revoked_device_id"],
                trust_status=DeviceTrustStatus.REVOKED,
                trust_score=0,
            ),
            resource_context={"resource_code": "vault-api"},
            request_meta={
                "ip_address": "203.0.113.99",
                "evaluated_at": datetime(2026, 12, 25, 2, 15, 0, tzinfo=UTC),
            },
        )
        assert pdp_result.score == 100
        assert pdp_result.risk_level == RiskLevel.CRITICAL
        assert pdp_result.recommended_action == AccessDecision.DENY

        risk_alerts = list(
            db.scalars(select(SecurityAlert).where(SecurityAlert.source == AlertSource.RISK)).all()
        )
        assert len(risk_alerts) == 2
        assert {a.severity for a in risk_alerts} == {"HIGH", "CRITICAL"}


def test_risk_stats_history_and_unified_alert_acknowledgement(risk_env) -> None:
    client, seeded = risk_env
    admin_headers = _auth_headers(seeded["admin_id"])

    # Trigger a HIGH risk assessment + insert a non-RISK alert to verify strict source scoping
    with seeded["session_factory"]() as db:
        emp = db.get(User, seeded["emp_id"])
        assert emp is not None
        emp.failed_login_attempts = 5
        uba_alert = SecurityAlert(
            source=AlertSource.UBA,
            severity="HIGH",
            status=AlertStatus.OPEN,
            title="UBA anomaly alert",
            description="Must not appear under /api/risk/alerts",
            user_id=seeded["emp_id"],
        )
        db.add(uba_alert)
        db.commit()
        uba_alert_id = uba_alert.id

    eval_resp = client.post(
        "/api/risk/evaluate",
        headers=admin_headers,
        json={
            "user_id": str(seeded["emp_id"]),
            "device_id": str(seeded["revoked_device_id"]),
            "ip_address": "203.0.113.77",
            "evaluated_at": datetime(2026, 12, 25, 3, 0, 0, tzinfo=UTC).isoformat(),
        },
    )
    assert eval_resp.status_code == 201
    assessment_id = eval_resp.json()["id"]
    risk_alert_id = eval_resp.json()["alert_id"]

    # History & detail endpoints
    list_resp = client.get("/api/risk/assessments", headers=admin_headers, params={"risk_level": "HIGH"})
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] == 1
    assert list_resp.json()["items"][0]["id"] == assessment_id

    detail_resp = client.get(f"/api/risk/assessments/{assessment_id}", headers=admin_headers)
    assert detail_resp.status_code == 200
    assert detail_resp.json()["score"] == 85

    # Stats endpoint
    stats_resp = client.get("/api/risk/stats", headers=admin_headers)
    assert stats_resp.status_code == 200
    stats = stats_resp.json()
    assert stats["total_assessments"] == 1
    assert stats["open_risk_alerts"] == 1
    assert len(stats["distribution"]) == 4

    # /api/risk/alerts returns only source="RISK" (never the UBA alert)
    alerts_resp = client.get("/api/risk/alerts", headers=admin_headers)
    assert alerts_resp.status_code == 200
    assert alerts_resp.json()["total"] == 1
    assert alerts_resp.json()["items"][0]["id"] == risk_alert_id
    assert alerts_resp.json()["items"][0]["source"] == "RISK"

    # Cannot acknowledge a non-RISK alert via /api/risk/alerts/{id}/acknowledge
    assert (
        client.post(f"/api/risk/alerts/{uba_alert_id}/acknowledge", headers=admin_headers).status_code == 404
    )

    # Acknowledge the RISK alert
    ack_resp = client.post(f"/api/risk/alerts/{risk_alert_id}/acknowledge", headers=admin_headers)
    assert ack_resp.status_code == 200
    assert ack_resp.json()["status"] == "ACKNOWLEDGED"
    assert ack_resp.json()["acknowledged_by"] == str(seeded["admin_id"])


def test_risk_rejects_tampered_payloads_and_enforces_rbac(risk_env) -> None:
    client, seeded = risk_env
    admin_headers = _auth_headers(seeded["admin_id"])
    emp_headers = _auth_headers(seeded["emp_id"])

    # Tampered frontend payloads injecting risk_score / risk_level / trust_status / decision -> 422
    for bad_payload in (
        {"user_id": str(seeded["emp_id"]), "risk_score": 0},
        {"user_id": str(seeded["emp_id"]), "risk_level": "LOW"},
        {"user_id": str(seeded["emp_id"]), "trust_status": "TRUSTED"},
        {"user_id": str(seeded["emp_id"]), "decision": "ALLOW"},
    ):
        resp = client.post("/api/risk/evaluate", headers=admin_headers, json=bad_payload)
        assert resp.status_code == 422
        assert resp.json()["error"]["code"] == "VALIDATION_ERROR"

    # Unauthenticated -> 401
    assert client.get("/api/risk/assessments").status_code == 401
    assert client.post("/api/risk/evaluate", json={}).status_code == 401

    # Employee -> 403 on all risk management endpoints
    assert client.get("/api/risk/assessments", headers=emp_headers).status_code == 403
    assert client.get("/api/risk/stats", headers=emp_headers).status_code == 403
    assert client.get("/api/risk/alerts", headers=emp_headers).status_code == 403
    assert client.post("/api/risk/evaluate", headers=emp_headers, json={}).status_code == 403


def test_default_risk_service_singleton_contract(risk_env) -> None:
    _, seeded = risk_env
    with seeded["session_factory"]() as db:
        res = risk_service.evaluate_risk(
            db,
            user_id=seeded["emp_id"],
            device_result=DeviceTrustResult(
                device_id=seeded["trusted_device_id"],
                trust_status=DeviceTrustStatus.TRUSTED,
                trust_score=92,
            ),
            resource_context={"resource_code": "hr-portal"},
            request_meta={
                "ip_address": "10.24.18.104",
                "evaluated_at": datetime(2026, 12, 25, 10, 0, 0, tzinfo=UTC),
            },
        )
        assert res.assessment_id is not None
        assert res.score == 0
        assert res.risk_level == RiskLevel.LOW
        assert res.recommended_action == AccessDecision.ALLOW
