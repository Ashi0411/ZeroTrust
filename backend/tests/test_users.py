"""Comprehensive tests for Admin User Management, User Profile, and IAM Role Assignment."""

from datetime import timedelta
from uuid import UUID, uuid4

import jwt
import pytest
from argon2 import PasswordHasher
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.enums import UserStatus
from app.database.base import Base, utc_now
from app.database.session import get_db
from app.main import app
from app.models.auth import UserSession
from app.models.iam import Permission, Role, RolePermission, UserRole
from app.models.user import User
from app.services.user_service import hash_password

TEST_JWT_SECRET = "test-zerotrust-jwt-secret-key-32-bytes-minimum"
TEST_JWT_ALGORITHM = "HS256"
_hasher = PasswordHasher()


def _make_token(
    user_id: UUID,
    *,
    token_type: str = "access",
    expires_delta: timedelta = timedelta(minutes=15),
    session_id: UUID | None = None,
) -> str:
    payload: dict[str, object] = {
        "sub": str(user_id),
        "type": token_type,
        "exp": utc_now() + expires_delta,
    }
    if session_id is not None:
        payload["sid"] = str(session_id)
    return jwt.encode(payload, TEST_JWT_SECRET, algorithm=TEST_JWT_ALGORITHM)


def _auth_headers(user_id: UUID, **kwargs) -> dict[str, str]:
    return {"Authorization": f"Bearer {_make_token(user_id, **kwargs)}"}


@pytest.fixture()
def test_env(monkeypatch: pytest.MonkeyPatch):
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

    # Seed canonical IAM roles, permissions, and baseline users.
    db: Session = TestingSessionLocal()
    roles = {
        "Admin": Role(name="Admin", description="Full platform administrator", is_system=True),
        "Security Analyst": Role(name="Security Analyst", description="SOC analyst", is_system=True),
        "Manager": Role(name="Manager", description="Department manager", is_system=True),
        "Employee": Role(name="Employee", description="Standard employee", is_system=True),
    }
    perm_hr = Permission(
        code="resource:hr:access",
        resource_type="resource",
        action="access",
        description="Access HR portal",
    )
    perm_admin = Permission(
        code="users:manage",
        resource_type="user",
        action="manage",
        description="Manage enterprise users",
    )
    db.add_all([*roles.values(), perm_hr, perm_admin])
    db.flush()

    db.add_all(
        [
            RolePermission(role_id=roles["Admin"].id, permission_id=perm_admin.id),
            RolePermission(role_id=roles["Employee"].id, permission_id=perm_hr.id),
        ]
    )

    admin_user = User(
        email="admin@abctech.local",
        password_hash=hash_password("AdminPass!2026"),
        full_name="Alice Admin",
        department="Security",
        status=UserStatus.ACTIVE,
        mfa_enabled=True,
    )
    manager_user = User(
        email="manager@abctech.local",
        password_hash=hash_password("ManagerPass!2026"),
        full_name="Bob Manager",
        department="Finance",
        status=UserStatus.ACTIVE,
    )
    employee_user = User(
        email="employee@abctech.local",
        password_hash=hash_password("EmployeePass!2026"),
        full_name="Cara Employee",
        department="HR",
        status=UserStatus.ACTIVE,
    )
    suspended_user = User(
        email="suspended@abctech.local",
        password_hash=hash_password("SuspendPass!2026"),
        full_name="Dan Suspended",
        department="IT",
        status=UserStatus.SUSPENDED,
        failed_login_attempts=6,
        locked_until=utc_now() + timedelta(minutes=30),
    )
    db.add_all([admin_user, manager_user, employee_user, suspended_user])
    db.flush()

    db.add_all(
        [
            UserRole(user_id=admin_user.id, role_id=roles["Admin"].id),
            UserRole(user_id=manager_user.id, role_id=roles["Manager"].id),
            UserRole(user_id=employee_user.id, role_id=roles["Employee"].id),
            UserRole(user_id=suspended_user.id, role_id=roles["Employee"].id),
        ]
    )
    db.commit()

    seeded = {
        "roles": {k: v.id for k, v in roles.items()},
        "admin_id": admin_user.id,
        "manager_id": manager_user.id,
        "employee_id": employee_user.id,
        "suspended_id": suspended_user.id,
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


# ---------------------------------------------------------------------------
# Admin User CRUD & Password Hash Exclusion
# ---------------------------------------------------------------------------


def test_admin_user_crud_and_password_hash_exclusion(test_env) -> None:
    client, seeded = test_env
    admin_headers = _auth_headers(seeded["admin_id"])

    # Create user with normalized email and initial IAM role
    create_resp = client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "email": "  New.Analyst@ABCTech.Local ",
            "password": "StrongPassword!1",
            "full_name": "Nora Analyst",
            "department": "Security",
            "role_ids": [str(seeded["roles"]["Security Analyst"])],
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["email"] == "new.analyst@abctech.local"
    assert created["full_name"] == "Nora Analyst"
    assert created["department"] == "Security"
    assert created["status"] == "ACTIVE"
    assert [r["name"] for r in created["roles"]] == ["Security Analyst"]
    assert "password_hash" not in created
    assert "password" not in created

    user_id = created["id"]

    # Verify Argon2id password hash persisted in DB
    with seeded["session_factory"]() as db:
        db_user = db.get(User, UUID(user_id))
        assert db_user is not None
        assert db_user.password_hash.startswith("$argon2id$")
        assert _hasher.verify(db_user.password_hash, "StrongPassword!1")

    # Get by ID
    get_resp = client.get(f"/api/users/{user_id}", headers=admin_headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["email"] == "new.analyst@abctech.local"
    assert "password_hash" not in get_resp.json()

    # Update user attributes & status
    patch_resp = client.patch(
        f"/api/users/{user_id}",
        headers=admin_headers,
        json={
            "full_name": "Nora Senior Analyst",
            "department": "Operations",
            "status": "SUSPENDED",
        },
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["full_name"] == "Nora Senior Analyst"
    assert updated["department"] == "Operations"
    assert updated["status"] == "SUSPENDED"
    assert "password_hash" not in updated

    # Delete user
    delete_resp = client.delete(f"/api/users/{user_id}", headers=admin_headers)
    assert delete_resp.status_code == 204

    # Confirm 404 after deletion
    missing_resp = client.get(f"/api/users/{user_id}", headers=admin_headers)
    assert missing_resp.status_code == 404
    assert missing_resp.json()["error"]["code"] == "USER_NOT_FOUND"


# ---------------------------------------------------------------------------
# Search, Filtering, Sorting, and Pagination
# ---------------------------------------------------------------------------


def test_list_users_search_filter_sort_and_pagination(test_env) -> None:
    client, seeded = test_env
    admin_headers = _auth_headers(seeded["admin_id"])

    # Search by partial name/email
    resp = client.get("/api/users", headers=admin_headers, params={"search": "cara"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 1
    assert body["items"][0]["email"] == "employee@abctech.local"
    assert "password_hash" not in body["items"][0]

    # Filter by role name (case-insensitive)
    role_resp = client.get("/api/users", headers=admin_headers, params={"role": "employee"})
    assert role_resp.status_code == 200
    assert role_resp.json()["total"] == 2

    # Filter by role UUID
    role_id_resp = client.get(
        "/api/users",
        headers=admin_headers,
        params={"role": str(seeded["roles"]["Manager"])},
    )
    assert role_id_resp.status_code == 200
    assert role_id_resp.json()["total"] == 1
    assert role_id_resp.json()["items"][0]["email"] == "manager@abctech.local"

    # Filter by department + status
    dept_status_resp = client.get(
        "/api/users",
        headers=admin_headers,
        params={"department": "it", "status": "SUSPENDED"},
    )
    assert dept_status_resp.status_code == 200
    assert dept_status_resp.json()["total"] == 1
    assert dept_status_resp.json()["items"][0]["email"] == "suspended@abctech.local"

    # Sort ascending by full_name + pagination (page_size=2)
    page1 = client.get(
        "/api/users",
        headers=admin_headers,
        params={"sort_by": "full_name", "sort_order": "asc", "page": 1, "page_size": 2},
    )
    assert page1.status_code == 200
    p1 = page1.json()
    assert p1["total"] == 4
    assert p1["total_pages"] == 2
    assert p1["page"] == 1
    assert p1["page_size"] == 2
    assert [u["full_name"] for u in p1["items"]] == ["Alice Admin", "Bob Manager"]

    page2 = client.get(
        "/api/users",
        headers=admin_headers,
        params={"sort_by": "full_name", "sort_order": "asc", "page": 2, "page_size": 2},
    )
    assert page2.status_code == 200
    assert [u["full_name"] for u in page2.json()["items"]] == ["Cara Employee", "Dan Suspended"]


# ---------------------------------------------------------------------------
# User Profile Management (`/api/users/me/profile`)
# ---------------------------------------------------------------------------


def test_user_profile_get_and_update_safe_fields_only(test_env) -> None:
    client, seeded = test_env
    emp_headers = _auth_headers(seeded["employee_id"])

    get_resp = client.get("/api/users/me/profile", headers=emp_headers)
    assert get_resp.status_code == 200
    profile = get_resp.json()
    assert profile["email"] == "employee@abctech.local"
    assert [r["name"] for r in profile["roles"]] == ["Employee"]
    assert profile["permissions"] == ["resource:hr:access"]
    assert "password_hash" not in profile

    patch_resp = client.patch(
        "/api/users/me/profile",
        headers=emp_headers,
        json={"full_name": "Cara Updated", "department": "People Ops"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["full_name"] == "Cara Updated"
    assert patch_resp.json()["department"] == "People Ops"

    # Mass assignment of privileged fields must be rejected (422)
    bad_patch = client.patch(
        "/api/users/me/profile",
        headers=emp_headers,
        json={"status": "SUSPENDED"},
    )
    assert bad_patch.status_code == 422
    assert bad_patch.json()["error"]["code"] == "VALIDATION_ERROR"


# ---------------------------------------------------------------------------
# Account Status Management & Session Revocation
# ---------------------------------------------------------------------------


def test_activate_and_deactivate_user_and_revoke_sessions(test_env) -> None:
    client, seeded = test_env
    admin_headers = _auth_headers(seeded["admin_id"])

    # Attach an active session to employee_user
    with seeded["session_factory"]() as db:
        session_row = UserSession(
            user_id=seeded["employee_id"],
            refresh_token_hash="hashed-refresh-token-1",
            expires_at=utc_now() + timedelta(days=7),
        )
        db.add(session_row)
        db.commit()
        session_id = session_row.id

    # Deactivate employee -> status becomes INACTIVE and active session is revoked
    deact_resp = client.post(
        f"/api/users/{seeded['employee_id']}/deactivate",
        headers=admin_headers,
    )
    assert deact_resp.status_code == 200
    assert deact_resp.json()["status"] == "INACTIVE"

    with seeded["session_factory"]() as db:
        refreshed_session = db.get(UserSession, session_id)
        assert refreshed_session is not None
        assert refreshed_session.revoked_at is not None

    # Token tied to revoked session is rejected (401)
    revoked_resp = client.get(
        "/api/users/me/profile",
        headers=_auth_headers(seeded["employee_id"], session_id=session_id),
    )
    assert revoked_resp.status_code == 401
    assert revoked_resp.json()["error"]["code"] == "SESSION_REVOKED"

    # Token without sid for inactive user is rejected (403)
    inactive_resp = client.get(
        "/api/users/me/profile",
        headers=_auth_headers(seeded["employee_id"]),
    )
    assert inactive_resp.status_code == 403
    assert inactive_resp.json()["error"]["code"] == "ACCOUNT_INACTIVE"

    # Activate suspended user -> resets failed_login_attempts & locked_until
    act_resp = client.post(
        f"/api/users/{seeded['suspended_id']}/activate",
        headers=admin_headers,
    )
    assert act_resp.status_code == 200
    activated = act_resp.json()
    assert activated["status"] == "ACTIVE"
    assert activated["failed_login_attempts"] == 0
    assert activated["locked_until"] is None

    # Admin cannot deactivate or delete self
    self_deact = client.post(
        f"/api/users/{seeded['admin_id']}/deactivate",
        headers=admin_headers,
    )
    assert self_deact.status_code == 400
    assert self_deact.json()["error"]["code"] == "CANNOT_DEACTIVATE_SELF"

    self_del = client.delete(f"/api/users/{seeded['admin_id']}", headers=admin_headers)
    assert self_del.status_code == 400
    assert self_del.json()["error"]["code"] == "CANNOT_DELETE_SELF"


# ---------------------------------------------------------------------------
# IAM Role Assignment (`POST/DELETE /api/users/{id}/roles`)
# ---------------------------------------------------------------------------


def test_role_assignment_and_removal(test_env) -> None:
    client, seeded = test_env
    admin_headers = _auth_headers(seeded["admin_id"])
    emp_id = seeded["employee_id"]
    analyst_role_id = seeded["roles"]["Security Analyst"]

    # Assign existing IAM role
    assign_resp = client.post(
        f"/api/users/{emp_id}/roles",
        headers=admin_headers,
        json={"role_id": str(analyst_role_id)},
    )
    assert assign_resp.status_code == 201
    assert sorted(r["name"] for r in assign_resp.json()["roles"]) == [
        "Employee",
        "Security Analyst",
    ]

    # Duplicate role assignment returns 409
    dup_resp = client.post(
        f"/api/users/{emp_id}/roles",
        headers=admin_headers,
        json={"role_id": str(analyst_role_id)},
    )
    assert dup_resp.status_code == 409
    assert dup_resp.json()["error"]["code"] == "ROLE_ALREADY_ASSIGNED"

    # Assigning non-existent role returns 404
    unknown_role_resp = client.post(
        f"/api/users/{emp_id}/roles",
        headers=admin_headers,
        json={"role_id": str(uuid4())},
    )
    assert unknown_role_resp.status_code == 404
    assert unknown_role_resp.json()["error"]["code"] == "ROLE_NOT_FOUND"

    # Remove role
    del_resp = client.delete(
        f"/api/users/{emp_id}/roles/{analyst_role_id}",
        headers=admin_headers,
    )
    assert del_resp.status_code == 200
    assert [r["name"] for r in del_resp.json()["roles"]] == ["Employee"]

    # Removing unassigned role returns 404
    missing_assign = client.delete(
        f"/api/users/{emp_id}/roles/{analyst_role_id}",
        headers=admin_headers,
    )
    assert missing_assign.status_code == 404
    assert missing_assign.json()["error"]["code"] == "ROLE_NOT_ASSIGNED"

    # Admin cannot remove their own Admin role
    own_admin_del = client.delete(
        f"/api/users/{seeded['admin_id']}/roles/{seeded['roles']['Admin']}",
        headers=admin_headers,
    )
    assert own_admin_del.status_code == 400
    assert own_admin_del.json()["error"]["code"] == "CANNOT_REMOVE_OWN_ADMIN_ROLE"


# ---------------------------------------------------------------------------
# Input Validation & Error Handling
# ---------------------------------------------------------------------------


def test_invalid_inputs_and_duplicate_email(test_env) -> None:
    client, seeded = test_env
    admin_headers = _auth_headers(seeded["admin_id"])

    # Weak password
    weak_pw = client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "email": "weak@abctech.local",
            "password": "short",
            "full_name": "Weak Pass",
        },
    )
    assert weak_pw.status_code == 422
    assert weak_pw.json()["error"]["code"] == "VALIDATION_ERROR"

    # Invalid email
    bad_email = client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "email": "not-an-email",
            "password": "StrongPassword!1",
            "full_name": "Bad Email",
        },
    )
    assert bad_email.status_code == 422

    # Duplicate email (case-insensitive)
    dup_email = client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "email": "ADMIN@abctech.local",
            "password": "StrongPassword!1",
            "full_name": "Duplicate Admin",
        },
    )
    assert dup_email.status_code == 409
    assert dup_email.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"

    # Invalid UUID path parameter
    bad_uuid = client.get("/api/users/not-a-uuid", headers=admin_headers)
    assert bad_uuid.status_code == 422

    # Non-existent role_ids during user creation
    bad_role = client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "email": "orphanrole@abctech.local",
            "password": "StrongPassword!1",
            "full_name": "Orphan Role",
            "role_ids": [str(uuid4())],
        },
    )
    assert bad_role.status_code == 404
    assert bad_role.json()["error"]["code"] == "ROLE_NOT_FOUND"


# ---------------------------------------------------------------------------
# Authorization & RBAC Enforcement
# ---------------------------------------------------------------------------


def test_unauthorized_and_rbac_enforcement(test_env) -> None:
    client, seeded = test_env

    # Unauthenticated request -> 401
    assert client.get("/api/users").status_code == 401
    assert client.get("/api/users/me/profile").status_code == 401

    # Expired token -> 401
    expired_headers = _auth_headers(seeded["admin_id"], expires_delta=timedelta(minutes=-5))
    expired_resp = client.get("/api/users", headers=expired_headers)
    assert expired_resp.status_code == 401
    assert expired_resp.json()["error"]["code"] == "TOKEN_EXPIRED"

    # Refresh token cannot be used as access token -> 401
    refresh_headers = _auth_headers(seeded["admin_id"], token_type="refresh")
    refresh_resp = client.get("/api/users", headers=refresh_headers)
    assert refresh_resp.status_code == 401
    assert refresh_resp.json()["error"]["code"] == "INVALID_TOKEN_TYPE"

    # Employee cannot list users, view other users, or perform admin writes
    emp_headers = _auth_headers(seeded["employee_id"])
    assert client.get("/api/users", headers=emp_headers).status_code == 403
    assert client.get(f"/api/users/{seeded['admin_id']}", headers=emp_headers).status_code == 403
    # Employee CAN view their own user record via /{id}
    assert client.get(f"/api/users/{seeded['employee_id']}", headers=emp_headers).status_code == 200
    assert (
        client.post(
            "/api/users",
            headers=emp_headers,
            json={
                "email": "nope@abctech.local",
                "password": "StrongPassword!1",
                "full_name": "Nope User",
            },
        ).status_code
        == 403
    )

    # Manager can read user directory & user details, but cannot mutate or assign roles
    mgr_headers = _auth_headers(seeded["manager_id"])
    assert client.get("/api/users", headers=mgr_headers).status_code == 200
    assert client.get(f"/api/users/{seeded['employee_id']}", headers=mgr_headers).status_code == 200
    assert (
        client.patch(
            f"/api/users/{seeded['employee_id']}",
            headers=mgr_headers,
            json={"department": "Tampered"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/users/{seeded['employee_id']}/deactivate",
            headers=mgr_headers,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/users/{seeded['employee_id']}/roles",
            headers=mgr_headers,
            json={"role_id": str(seeded["roles"]["Admin"])},
        ).status_code
        == 403
    )
