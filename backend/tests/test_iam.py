"""Comprehensive tests for Prompt 06 IAM (RBAC) module."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import auth_rate_limiter
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app.models.iam import Permission, Role, RolePermission, UserRole
from app.models.user import User
from app.services.iam_service import IAMService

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

    with TestingSessionLocal() as db:
        IAMService.seed_baseline_iam(db)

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


def _create_user_with_role(SessionFactory, client: TestClient, email: str, role_name: str) -> str:
    reg = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": STRONG_PASSWORD,
            "full_name": f"{role_name} User",
            "department": "Security",
        },
    )
    assert reg.status_code == 201

    if role_name != "Employee":
        with SessionFactory() as db:
            user = db.scalar(select(User).where(User.email == email))
            role = db.scalar(select(Role).where(Role.name == role_name))
            assert user is not None and role is not None
            # Replace default Employee role with requested role for clean role isolation tests
            db.query(UserRole).filter(UserRole.user_id == user.id).delete()
            db.add(UserRole(user_id=user.id, role_id=role.id))
            db.commit()

    login = client.post("/api/auth/login", json={"email": email, "password": STRONG_PASSWORD})
    assert login.status_code == 200
    return login.json()["access_token"]


def test_baseline_seeding_is_idempotent(db_and_client) -> None:
    SessionFactory, _ = db_and_client
    with SessionFactory() as db:
        IAMService.seed_baseline_iam(db)  # Second call must not duplicate rows
        role_names = sorted(db.scalars(select(Role.name)).all())
        assert role_names == ["Admin", "Employee", "Manager", "Security Analyst"]
        perms = db.scalars(select(Permission.code)).all()
        assert "iam:manage" in perms
        assert "resource:finance:access" in perms
        assert "resource:hr:access" in perms
        assert "resource:it_admin:access" in perms


def test_admin_role_and_permission_crud_and_assignment(db_and_client) -> None:
    SessionFactory, client = db_and_client
    admin_token = _create_user_with_role(SessionFactory, client, "admin@abctech.com", "Admin")
    headers = {"Authorization": f"Bearer {admin_token}"}

    # List roles & permissions
    roles_resp = client.get("/api/iam/roles", headers=headers)
    assert roles_resp.status_code == 200
    assert len(roles_resp.json()) == 4

    # Create custom role
    created_role = client.post(
        "/api/iam/roles",
        json={"name": "Auditor", "description": "Read-only compliance auditor."},
        headers=headers,
    )
    assert created_role.status_code == 201
    role_id = created_role.json()["id"]

    # Create custom permission
    created_perm = client.post(
        "/api/iam/permissions",
        json={
            "code": "audit:export",
            "resource_type": "audit",
            "action": "export",
            "description": "Export compliance reports.",
        },
        headers=headers,
    )
    assert created_perm.status_code == 201
    perm_id = created_perm.json()["id"]

    # Duplicate permission rejected
    dup_perm = client.post(
        "/api/iam/permissions",
        json={"code": "audit:export", "resource_type": "audit", "action": "export"},
        headers=headers,
    )
    assert dup_perm.status_code == 409

    # Assign permission to role
    assigned = client.post(
        f"/api/iam/roles/{role_id}/permissions",
        json={"permission_ids": [perm_id]},
        headers=headers,
    )
    assert assigned.status_code == 200
    assert [p["code"] for p in assigned.json()["permissions"]] == ["audit:export"]

    # Update custom role
    updated = client.patch(
        f"/api/iam/roles/{role_id}",
        json={"name": "Compliance Auditor", "description": "Updated"},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Compliance Auditor"

    # Remove permission from role
    removed = client.delete(f"/api/iam/roles/{role_id}/permissions/{perm_id}", headers=headers)
    assert removed.status_code == 200
    assert removed.json()["permissions"] == []

    # Delete custom role
    deleted = client.delete(f"/api/iam/roles/{role_id}", headers=headers)
    assert deleted.status_code == 200

    # Built-in system role cannot be deleted or renamed
    admin_role = next(r for r in roles_resp.json() if r["name"] == "Admin")
    del_sys = client.delete(f"/api/iam/roles/{admin_role['id']}", headers=headers)
    assert del_sys.status_code == 400
    assert del_sys.json()["error"]["code"] == "SYSTEM_ROLE_PROTECTED"

    rename_sys = client.patch(
        f"/api/iam/roles/{admin_role['id']}",
        json={"name": "SuperAdmin"},
        headers=headers,
    )
    assert rename_sys.status_code == 400
    assert rename_sys.json()["error"]["code"] == "SYSTEM_ROLE_IMMUTABLE"


def test_role_authorization_401_and_403_boundaries(db_and_client) -> None:
    SessionFactory, client = db_and_client

    # Unauthenticated -> 401
    assert client.get("/api/iam/roles").status_code == 401

    # Employee -> 403 on both read and write
    emp_token = _create_user_with_role(SessionFactory, client, "emp@abctech.com", "Employee")
    emp_headers = {"Authorization": f"Bearer {emp_token}"}
    assert client.get("/api/iam/roles", headers=emp_headers).status_code == 403
    assert client.post("/api/iam/roles", json={"name": "RogueRole"}, headers=emp_headers).status_code == 403

    # Security Analyst -> 200 on read (has iam:read), 403 on write (lacks iam:manage)
    analyst_token = _create_user_with_role(SessionFactory, client, "analyst@abctech.com", "Security Analyst")
    analyst_headers = {"Authorization": f"Bearer {analyst_token}"}
    assert client.get("/api/iam/roles", headers=analyst_headers).status_code == 200
    assert client.get("/api/iam/permissions", headers=analyst_headers).status_code == 200
    assert (
        client.post("/api/iam/roles", json={"name": "RogueRole"}, headers=analyst_headers).status_code == 403
    )


def test_privilege_escalation_blocked_for_delegated_iam_manager(db_and_client) -> None:
    SessionFactory, client = db_and_client
    manager_token = _create_user_with_role(SessionFactory, client, "mgr@abctech.com", "Manager")

    # Even if Manager were delegated `iam:manage`, they still cannot modify Admin or grant IT Admin perms
    with SessionFactory() as db:
        mgr_role = db.scalar(select(Role).where(Role.name == "Manager"))
        admin_role = db.scalar(select(Role).where(Role.name == "Admin"))
        emp_role = db.scalar(select(Role).where(Role.name == "Employee"))
        iam_manage = db.scalar(select(Permission).where(Permission.code == "iam:manage"))
        it_admin_perm = db.scalar(select(Permission).where(Permission.code == "resource:it_admin:access"))
        assert mgr_role and admin_role and emp_role and iam_manage and it_admin_perm
        db.add(RolePermission(role_id=mgr_role.id, permission_id=iam_manage.id))
        db.commit()
        admin_role_id = admin_role.id
        emp_role_id = emp_role.id
        it_admin_perm_id = it_admin_perm.id

    headers = {"Authorization": f"Bearer {manager_token}"}

    # 1. Cannot modify higher-privilege Admin role
    esc1 = client.patch(
        f"/api/iam/roles/{admin_role_id}",
        json={"description": "Hijacked"},
        headers=headers,
    )
    assert esc1.status_code == 403
    assert esc1.json()["error"]["code"] == "PRIVILEGE_ESCALATION_BLOCKED"

    # 2. Cannot grant a permission they do not hold themselves
    esc2 = client.post(
        f"/api/iam/roles/{emp_role_id}/permissions",
        json={"permission_ids": [str(it_admin_perm_id)]},
        headers=headers,
    )
    assert esc2.status_code == 403
    assert esc2.json()["error"]["code"] == "PRIVILEGE_ESCALATION_BLOCKED"
