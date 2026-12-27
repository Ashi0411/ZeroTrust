"""Comprehensive tests for Prompt 04 Authentication & Self-Registration module."""

from datetime import timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.enums import UserStatus
from app.core.security import (
    auth_rate_limiter,
    create_access_token,
    create_password_reset_token,
    hash_opaque_token,
)
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app.models.auth import UserSession
from app.models.device import Device
from app.models.user import User

STRONG_PASSWORD = "ZeroTrust!2026User"
NEW_STRONG_PASSWORD = "Updated!2026Secure"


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


def _register_user(
    client: TestClient,
    *,
    email: str = "alice@abctech.com",
    password: str = STRONG_PASSWORD,
    full_name: str = "Alice Fernando",
    department: str = "Finance",
):
    return client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": full_name,
            "department": department,
        },
    )


def test_register_employee_success_and_argon2id_storage(db_and_client) -> None:
    SessionFactory, client = db_and_client
    resp = _register_user(client, email="Alice.User@ABCTech.com")
    assert resp.status_code == 201
    data = resp.json()
    assert data["user"]["email"] == "alice.user@abctech.com"
    assert data["user"]["status"] == "ACTIVE"
    assert data["user"]["roles"] == ["Employee"]
    assert data["user"]["mfa_enabled"] is False
    assert "password_hash" not in data["user"]

    with SessionFactory() as db:
        user = db.scalar(select(User).where(User.email == "alice.user@abctech.com"))
        assert user is not None
        assert user.password_hash.startswith("$argon2id$")
        assert STRONG_PASSWORD not in user.password_hash


def test_register_weak_password_and_duplicate_email(db_and_client) -> None:
    _, client = db_and_client

    weak = _register_user(client, email="weak@abctech.com", password="weakpassword")
    assert weak.status_code == 422
    assert weak.json()["error"]["code"] == "WEAK_PASSWORD"

    first = _register_user(client, email="dup@abctech.com")
    assert first.status_code == 201

    dup = _register_user(client, email="DUP@abctech.com")
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "EMAIL_ALREADY_REGISTERED"


def test_login_success_stores_hashed_refresh_token_and_device_id(db_and_client) -> None:
    SessionFactory, client = db_and_client
    _register_user(client)

    device_uuid = str(uuid4())
    resp = client.post(
        "/api/auth/login",
        json={"email": "alice@abctech.com", "password": STRONG_PASSWORD},
        headers={"X-Device-Id": device_uuid},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["mfa_required"] is False
    assert body["access_token"]
    assert body["refresh_token"]
    assert body["user"]["roles"] == ["Employee"]

    with SessionFactory() as db:
        session = db.scalar(select(UserSession))
        device = db.scalar(select(Device).where(Device.client_device_uuid == device_uuid))
        assert session is not None
        assert device is not None
        assert session.device_id == device.id
        assert session.refresh_token_hash == hash_opaque_token(body["refresh_token"])
        assert session.refresh_token_hash != body["refresh_token"]


def test_login_invalid_credentials_and_account_lockout(db_and_client) -> None:
    _, client = db_and_client
    _register_user(client)

    for _ in range(5):
        resp = client.post(
            "/api/auth/login",
            json={"email": "alice@abctech.com", "password": "WrongPassword!99"},
        )
        assert resp.status_code == 401
        assert resp.json()["error"]["code"] == "INVALID_CREDENTIALS"

    # 6th attempt even with valid password must be locked out
    locked = client.post(
        "/api/auth/login",
        json={"email": "alice@abctech.com", "password": STRONG_PASSWORD},
    )
    assert locked.status_code == 429
    assert locked.json()["error"]["code"] == "ACCOUNT_LOCKED"


def test_disabled_and_suspended_account_cannot_login(db_and_client) -> None:
    SessionFactory, client = db_and_client
    _register_user(client, email="inactive@abctech.com")
    _register_user(client, email="suspended@abctech.com")

    with SessionFactory() as db:
        u1 = db.scalar(select(User).where(User.email == "inactive@abctech.com"))
        u2 = db.scalar(select(User).where(User.email == "suspended@abctech.com"))
        assert u1 is not None and u2 is not None
        u1.status = UserStatus.INACTIVE
        u2.status = UserStatus.SUSPENDED
        db.commit()

    r1 = client.post(
        "/api/auth/login",
        json={"email": "inactive@abctech.com", "password": STRONG_PASSWORD},
    )
    assert r1.status_code == 403
    assert r1.json()["error"]["code"] == "ACCOUNT_INACTIVE"

    r2 = client.post(
        "/api/auth/login",
        json={"email": "suspended@abctech.com", "password": STRONG_PASSWORD},
    )
    assert r2.status_code == 403
    assert r2.json()["error"]["code"] == "ACCOUNT_SUSPENDED"


def test_mfa_enabled_user_receives_mfa_challenge_on_login(db_and_client) -> None:
    SessionFactory, client = db_and_client
    _register_user(client, email="mfa@abctech.com")

    with SessionFactory() as db:
        user = db.scalar(select(User).where(User.email == "mfa@abctech.com"))
        assert user is not None
        user.mfa_enabled = True
        db.commit()

    resp = client.post(
        "/api/auth/login",
        json={"email": "mfa@abctech.com", "password": STRONG_PASSWORD},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["mfa_required"] is True
    assert body["mfa_token"]
    assert body["access_token"] is None
    assert body["refresh_token"] is None


def test_me_endpoint_valid_expired_and_logged_out_tokens(db_and_client) -> None:
    SessionFactory, client = db_and_client
    _register_user(client)

    login_resp = client.post(
        "/api/auth/login",
        json={"email": "alice@abctech.com", "password": STRONG_PASSWORD},
    ).json()
    access_token = login_resp["access_token"]
    refresh_token = login_resp["refresh_token"]

    # Valid /me
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {access_token}"})
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "alice@abctech.com"
    assert me.json()["mfa_verified"] is False

    # Missing token
    no_auth = client.get("/api/auth/me")
    assert no_auth.status_code == 401

    # Expired access token
    with SessionFactory() as db:
        user = db.scalar(select(User).where(User.email == "alice@abctech.com"))
        session = db.scalar(select(UserSession))
        assert user is not None and session is not None
        expired_token, _ = create_access_token(
            user_id=user.id,
            roles=["Employee"],
            session_id=session.id,
            mfa_verified=False,
            expires_delta=timedelta(seconds=-10),
        )
    exp_resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert exp_resp.status_code == 401
    assert exp_resp.json()["error"]["code"] == "TOKEN_EXPIRED"

    # Logout revokes session for both access and refresh tokens
    logout_resp = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {access_token}"})
    assert logout_resp.status_code == 200

    after_logout = client.get("/api/auth/me", headers={"Authorization": f"Bearer {access_token}"})
    assert after_logout.status_code == 401
    assert after_logout.json()["error"]["code"] == "SESSION_REVOKED"

    refresh_after_logout = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
    assert refresh_after_logout.status_code == 401


def test_refresh_token_rotation_invalidates_previous_token(db_and_client) -> None:
    _, client = db_and_client
    _register_user(client)

    login_data = client.post(
        "/api/auth/login",
        json={"email": "alice@abctech.com", "password": STRONG_PASSWORD},
    ).json()
    old_refresh = login_data["refresh_token"]

    rotated = client.post("/api/auth/refresh", json={"refresh_token": old_refresh})
    assert rotated.status_code == 200
    new_data = rotated.json()
    assert new_data["refresh_token"] != old_refresh
    assert new_data["access_token"]

    # Replaying old refresh token fails
    replay = client.post("/api/auth/refresh", json={"refresh_token": old_refresh})
    assert replay.status_code == 401
    assert replay.json()["error"]["code"] == "INVALID_REFRESH_TOKEN"

    # New access token works
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_data['access_token']}"})
    assert me.status_code == 200


def test_password_reset_flow_single_use_and_revokes_sessions(db_and_client) -> None:
    SessionFactory, client = db_and_client
    _register_user(client)

    # Unknown email still returns generic 200 (no enumeration)
    unknown = client.post("/api/auth/forgot-password", json={"email": "nobody@abctech.com"})
    assert unknown.status_code == 200
    assert unknown.json()["demo_reset_token"] is None

    # Active login session before password reset
    login_data = client.post(
        "/api/auth/login",
        json={"email": "alice@abctech.com", "password": STRONG_PASSWORD},
    ).json()
    old_access = login_data["access_token"]

    # Request reset & generate token
    forgot = client.post("/api/auth/forgot-password", json={"email": "alice@abctech.com"})
    assert forgot.status_code == 200

    with SessionFactory() as db:
        db_session: Session = db
        user = db_session.scalar(select(User).where(User.email == "alice@abctech.com"))
        assert user is not None
        reset_token = create_password_reset_token(user_id=user.id, password_hash=user.password_hash)

    reset = client.post(
        "/api/auth/reset-password",
        json={"reset_token": reset_token, "new_password": NEW_STRONG_PASSWORD},
    )
    assert reset.status_code == 200

    # Reusing the same reset token must fail
    reuse = client.post(
        "/api/auth/reset-password",
        json={"reset_token": reset_token, "new_password": "Another!2026Password"},
    )
    assert reuse.status_code == 401
    assert reuse.json()["error"]["code"] == "RESET_TOKEN_ALREADY_USED"

    # Existing session was revoked
    old_me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_access}"})
    assert old_me.status_code == 401

    # Old password fails, new password succeeds
    old_login = client.post(
        "/api/auth/login",
        json={"email": "alice@abctech.com", "password": STRONG_PASSWORD},
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/api/auth/login",
        json={"email": "alice@abctech.com", "password": NEW_STRONG_PASSWORD},
    )
    assert new_login.status_code == 200
