"""Comprehensive tests for Prompt 07 Central Policy Engine (PDP/PEP) & Protected Resources."""

from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse
from uuid import UUID, uuid4

import pyotp
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.enums import AccessDecision, DeviceTrustStatus, RiskLevel, UserStatus
from app.core.security import auth_rate_limiter
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app.models.iam import Role, UserRole
from app.models.mfa import MFAMethod
from app.models.policy import AccessRequest, Resource
from app.models.user import User
from app.services.iam_service import IAMService
from app.services.integrations import (
    DeviceTrustResult,
    RiskResult,
    get_device_trust_service,
    get_risk_assessment_service,
    get_security_monitoring_service,
)
from app.services.policy_engine import PolicyEngineService

STRONG_PASSWORD = "ZeroTrust!2026User"


class StubDeviceTrust:
    def __init__(self, trust_status: DeviceTrustStatus = DeviceTrustStatus.TRUSTED, fail: bool = False):
        self.trust_status = trust_status
        self.fail = fail

    def get_device_trust(
        self, db: Session, user_id: UUID, client_device_uuid: str | None
    ) -> DeviceTrustResult:
        if self.fail:
            raise RuntimeError("Device trust service down")
        return DeviceTrustResult(
            device_id=uuid4(),
            trust_status=self.trust_status,
            trust_score=95 if self.trust_status == DeviceTrustStatus.TRUSTED else 30,
            is_simulated_posture=True,
        )


class StubRiskEngine:
    def __init__(self, score: int = 12, level: RiskLevel = RiskLevel.LOW, fail: bool = False):
        self.score = score
        self.level = level
        self.fail = fail

    def evaluate_risk(self, db, user_id, device_result, resource_context, request_meta) -> RiskResult:
        if self.fail:
            raise RuntimeError("Risk engine down")
        action = (
            AccessDecision.ALLOW
            if self.score < 30
            else AccessDecision.STEP_UP_MFA
            if self.score < 70
            else AccessDecision.DENY
        )
        return RiskResult(
            assessment_id=uuid4(),
            score=self.score,
            risk_level=self.level,
            recommended_action=action,
            factors=[],
        )


class RecordingMonitor:
    def __init__(self) -> None:
        self.decisions: list[dict] = []
        self.audits: list[dict] = []

    def record_access_decision(self, db: Session, event_payload: dict) -> None:
        self.decisions.append(event_payload)

    def record_audit_log(
        self, db, actor_id, action, target_type, target_id, metadata=None, alert_source=None
    ):
        self.audits.append({"action": action, "target_type": target_type, "target_id": target_id})


@pytest.fixture()
def env():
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

    monitor = RecordingMonitor()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_device_trust_service] = lambda: StubDeviceTrust()
    app.dependency_overrides[get_risk_assessment_service] = lambda: StubRiskEngine()
    app.dependency_overrides[get_security_monitoring_service] = lambda: monitor

    with TestClient(app) as client:
        yield TestingSessionLocal, client, monitor

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    auth_rate_limiter.reset()


def _create_user_token(SessionFactory, client: TestClient, email: str, role_name: str = "Employee") -> str:
    reg = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": STRONG_PASSWORD,
            "full_name": f"{role_name} Demo",
            "department": "Operations",
        },
    )
    assert reg.status_code == 201

    if role_name != "Employee":
        with SessionFactory() as db:
            user = db.scalar(select(User).where(User.email == email))
            role = db.scalar(select(Role).where(Role.name == role_name))
            assert user and role
            db.query(UserRole).filter(UserRole.user_id == user.id).delete()
            db.add(UserRole(user_id=user.id, role_id=role.id))
            db.commit()

    login = client.post("/api/auth/login", json={"email": email, "password": STRONG_PASSWORD})
    assert login.status_code == 200
    return login.json()["access_token"]


def _get_resource_id(SessionFactory, code: str) -> str:
    with SessionFactory() as db:
        res = db.scalar(select(Resource).where(Resource.code == code))
        assert res is not None
        return str(res.id)


def test_seeded_abc_resources_and_admin_policy_crud(env) -> None:
    SessionFactory, client, monitor = env
    admin_token = _create_user_token(SessionFactory, client, "admin@abctech.com", "Admin")
    emp_token = _create_user_token(SessionFactory, client, "emp@abctech.com", "Employee")

    # 5 ABC Technologies resources seeded
    res_list = client.get("/api/resources", headers={"Authorization": f"Bearer {emp_token}"})
    assert res_list.status_code == 200
    codes = {r["code"] for r in res_list.json()}
    assert codes == {
        "hr-portal",
        "finance-portal",
        "it-admin-portal",
        "internal-documents",
        "project-portal",
    }

    # Employee cannot create policies (403)
    emp_create = client.post(
        "/api/policies",
        json={"name": "Unauthorized Policy", "max_risk_score": 50},
        headers={"Authorization": f"Bearer {emp_token}"},
    )
    assert emp_create.status_code == 403

    # Admin creates, updates, and deletes policy (audit logged)
    hr_id = _get_resource_id(SessionFactory, "hr-portal")
    created = client.post(
        "/api/policies",
        json={
            "name": "HR Strict Policy",
            "resource_id": hr_id,
            "allowed_roles": ["Manager", "Admin"],
            "min_device_trust": "TRUSTED",
            "max_risk_score": 40,
            "priority": 10,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert created.status_code == 201
    policy_id = created.json()["id"]

    updated = client.patch(
        f"/api/policies/{policy_id}",
        json={"max_risk_score": 35},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert updated.status_code == 200
    assert updated.json()["max_risk_score"] == 35

    deleted = client.delete(
        f"/api/policies/{policy_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert deleted.status_code == 200
    assert [a["action"] for a in monitor.audits] == [
        "POLICY_CREATED",
        "POLICY_UPDATED",
        "POLICY_DELETED",
    ]


def test_pdp_allow_and_pep_protected_resource_access(env) -> None:
    SessionFactory, client, monitor = env
    emp_token = _create_user_token(SessionFactory, client, "emp@abctech.com", "Employee")
    proj_id = _get_resource_id(SessionFactory, "project-portal")
    headers = {"Authorization": f"Bearer {emp_token}"}

    # PDP ALLOW
    pdp = client.post("/api/access/request", json={"resource_id": proj_id}, headers=headers)
    assert pdp.status_code == 200
    assert pdp.json()["decision"] == "ALLOW"
    assert pdp.json()["risk_score"] == 12
    assert len(monitor.decisions) == 1

    # PEP ALLOW returns simulated ABC Technologies portal data
    pep = client.get(f"/api/resources/{proj_id}/access", headers=headers)
    assert pep.status_code == 200
    assert pep.json()["portal_data"]["organization"] == "ABC Technologies"
    assert pep.json()["decision"]["decision"] == "ALLOW"


def test_pdp_step_up_mfa_and_reevaluation_flow(env) -> None:
    SessionFactory, client, _ = env
    emp_token = _create_user_token(SessionFactory, client, "stepup@abctech.com", "Employee")
    docs_id = _get_resource_id(SessionFactory, "internal-documents")
    headers = {"Authorization": f"Bearer {emp_token}"}

    # Enable TOTP MFA for user
    uri = client.post("/api/mfa/setup", headers=headers).json()["provisioning_uri"]
    secret = parse_qs(urlparse(uri).query)["secret"][0]
    totp = pyotp.TOTP(secret)
    client.post("/api/mfa/verify-setup", json={"otp_code": totp.now()}, headers=headers)

    # Simulate Medium Risk (45) + PENDING device
    app.dependency_overrides[get_device_trust_service] = lambda: StubDeviceTrust(DeviceTrustStatus.PENDING)
    app.dependency_overrides[get_risk_assessment_service] = lambda: StubRiskEngine(
        score=45, level=RiskLevel.MEDIUM
    )

    # 1. Initial PDP request -> STEP_UP_MFA
    first = client.post("/api/access/request", json={"resource_id": docs_id}, headers=headers)
    assert first.status_code == 200
    assert first.json()["decision"] == "STEP_UP_MFA"
    req_id = first.json()["access_request_id"]

    # Direct PEP attempt without step_up_token is blocked
    pep_blocked = client.get(f"/api/resources/{docs_id}/access", headers=headers)
    assert pep_blocked.status_code == 403
    assert pep_blocked.json()["error"]["code"] == "STEP_UP_MFA_REQUIRED"

    # 2. Complete Step-Up MFA (advance last_used_at to simulate next TOTP slot)
    with SessionFactory() as db:
        method = db.scalar(select(MFAMethod))
        assert method is not None
        method.last_used_at = datetime.now(UTC) - timedelta(seconds=60)
        db.commit()

    step_up = client.post(
        "/api/mfa/step-up",
        json={"otp_code": totp.now(), "access_request_id": req_id},
        headers=headers,
    )
    assert step_up.status_code == 200
    step_up_token = step_up.json()["step_up_token"]

    # 3. Re-submit PDP request with step_up_token -> ALLOW
    second = client.post(
        "/api/access/request",
        json={"resource_id": docs_id, "step_up_token": step_up_token},
        headers=headers,
    )
    assert second.status_code == 200
    assert second.json()["decision"] == "ALLOW"
    assert second.json()["step_up_verified"] is True

    # 4. PEP access with X-Step-Up-Token succeeds
    pep_ok = client.get(
        f"/api/resources/{docs_id}/access",
        headers={**headers, "X-Step-Up-Token": step_up_token},
    )
    assert pep_ok.status_code == 200


def test_pdp_deny_hard_overrides_high_risk_revoked_device_and_missing_permission(env) -> None:
    SessionFactory, client, _ = env
    emp_token = _create_user_token(SessionFactory, client, "emp2@abctech.com", "Employee")
    hr_id = _get_resource_id(SessionFactory, "hr-portal")
    proj_id = _get_resource_id(SessionFactory, "project-portal")
    headers = {"Authorization": f"Bearer {emp_token}"}

    # 1. Missing IAM permission (Employee -> HR Portal) denied even with TRUSTED device & LOW risk
    no_perm = client.post("/api/access/request", json={"resource_id": hr_id}, headers=headers)
    assert no_perm.status_code == 403
    assert no_perm.json()["decision"] == "DENY"

    # 2. REVOKED device denied even with LOW risk
    app.dependency_overrides[get_device_trust_service] = lambda: StubDeviceTrust(DeviceTrustStatus.REVOKED)
    revoked = client.post("/api/access/request", json={"resource_id": proj_id}, headers=headers)
    assert revoked.status_code == 403
    assert revoked.json()["decision"] == "DENY"

    # 3. HIGH risk (82) denied even with TRUSTED device
    app.dependency_overrides[get_device_trust_service] = lambda: StubDeviceTrust(DeviceTrustStatus.TRUSTED)
    app.dependency_overrides[get_risk_assessment_service] = lambda: StubRiskEngine(
        score=82, level=RiskLevel.HIGH
    )
    high_risk = client.post("/api/access/request", json={"resource_id": proj_id}, headers=headers)
    assert high_risk.status_code == 403
    assert high_risk.json()["decision"] == "DENY"


def test_pdp_fail_closed_tamper_resistance_and_revoked_session(env) -> None:
    SessionFactory, client, _ = env
    emp_token = _create_user_token(SessionFactory, client, "emp3@abctech.com", "Employee")
    proj_id = _get_resource_id(SessionFactory, "project-portal")
    headers = {"Authorization": f"Bearer {emp_token}"}

    # 1. Tampered payload attempting to inject risk_score or trust_status is rejected (422)
    tampered = client.post(
        "/api/access/request",
        json={"resource_id": proj_id, "risk_score": 0, "trust_status": "TRUSTED"},
        headers=headers,
    )
    assert tampered.status_code == 422
    assert tampered.json()["error"]["code"] == "VALIDATION_ERROR"

    # 2. Unavailable Device Trust service -> fail-closed DENY
    app.dependency_overrides[get_device_trust_service] = lambda: StubDeviceTrust(fail=True)
    dt_down = client.post("/api/access/request", json={"resource_id": proj_id}, headers=headers)
    assert dt_down.status_code == 403
    assert dt_down.json()["decision"] == "DENY"

    # 3. Unavailable Risk Assessment service -> fail-closed DENY
    app.dependency_overrides[get_device_trust_service] = lambda: StubDeviceTrust()
    app.dependency_overrides[get_risk_assessment_service] = lambda: StubRiskEngine(fail=True)
    risk_down = client.post("/api/access/request", json={"resource_id": proj_id}, headers=headers)
    assert risk_down.status_code == 403
    assert risk_down.json()["decision"] == "DENY"

    # 4. Unauthenticated direct PEP access rejected (401)
    assert client.get(f"/api/resources/{proj_id}/access").status_code == 401

    # 5. Disabled account rejected (403)
    with SessionFactory() as db:
        user = db.scalar(select(User).where(User.email == "emp3@abctech.com"))
        assert user is not None
        user.status = UserStatus.SUSPENDED
        db.commit()
    suspended = client.post("/api/access/request", json={"resource_id": proj_id}, headers=headers)
    assert suspended.status_code == 403

    # Verify access requests were persisted in DB
    with SessionFactory() as db:
        stored = db.scalars(select(AccessRequest)).all()
        assert len(stored) == 2
