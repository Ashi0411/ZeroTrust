"""Idempotent CLI bootstrap script for ZeroTrust Admin account & optional demo data.

Usage (from `backend/`):
    python scripts/seed_demo.py --admin-email admin@abctech.com --admin-password "<STRONG_PASSWORD>"
    python scripts/seed_demo.py --generate-password --with-demo-users

Or via environment variables:
    ZEROTRUST_ADMIN_EMAIL=admin@abctech.com
    ZEROTRUST_ADMIN_PASSWORD=<STRONG_PASSWORD>
    ZEROTRUST_ADMIN_NAME="ZeroTrust Admin"
"""

from __future__ import annotations

# ruff: noqa: E402
import argparse
import os
import secrets
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.enums import DeviceTrustStatus, UserStatus
from app.core.security import hash_password, validate_password_strength
from app.database.session import SessionLocal
from app.models.iam import Role, UserRole
from app.models.policy import AccessPolicy, Resource
from app.models.user import User
from app.services.iam_service import IAMService
from app.services.policy_engine import PolicyEngineService


def _generate_strong_password() -> str:
    return f"Zt!{secrets.token_urlsafe(12)}9A"


def _ensure_user_with_role(
    db: Session,
    *,
    email: str,
    password: str,
    full_name: str,
    department: str,
    role_name: str,
) -> tuple[User, bool]:
    normalized = email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized))
    created = False

    if user is None:
        validate_password_strength(password)
        user = User(
            email=normalized,
            password_hash=hash_password(password),
            full_name=full_name.strip(),
            department=department,
            status=UserStatus.ACTIVE,
            mfa_enabled=False,
        )
        db.add(user)
        db.flush()
        created = True

    role = db.scalar(select(Role).where(Role.name == role_name))
    if role is not None:
        existing_link = db.scalar(
            select(UserRole).where(UserRole.user_id == user.id, UserRole.role_id == role.id)
        )
        if existing_link is None:
            db.add(UserRole(user_id=user.id, role_id=role.id))

    db.commit()
    db.refresh(user)
    return user, created


def _seed_baseline_policies(db: Session) -> int:
    resources = {r.code: r for r in db.scalars(select(Resource)).all()}
    existing_names = set(db.scalars(select(AccessPolicy.name)).all())

    policy_specs = [
        {
            "name": "Finance Portal Strict Policy",
            "resource_code": "finance-portal",
            "allowed_roles": ["Admin", "Manager"],
            "required_permission": "resource:finance:access",
            "min_device_trust": DeviceTrustStatus.TRUSTED,
            "max_risk_score": 50,
            "priority": 10,
        },
        {
            "name": "HR Portal Zero Trust Policy",
            "resource_code": "hr-portal",
            "allowed_roles": ["Admin", "Manager"],
            "required_permission": "resource:hr:access",
            "min_device_trust": DeviceTrustStatus.TRUSTED,
            "max_risk_score": 60,
            "priority": 20,
        },
        {
            "name": "IT Admin Portal Critical Policy",
            "resource_code": "it-admin-portal",
            "allowed_roles": ["Admin"],
            "required_permission": "resource:it_admin:access",
            "min_device_trust": DeviceTrustStatus.TRUSTED,
            "max_risk_score": 40,
            "priority": 5,
        },
    ]

    created_count = 0
    for spec in policy_specs:
        if spec["name"] in existing_names:
            continue
        res = resources.get(spec["resource_code"])
        if res is None:
            continue
        db.add(
            AccessPolicy(
                name=spec["name"],
                resource_id=res.id,
                allowed_roles=spec["allowed_roles"],
                required_permission=spec["required_permission"],
                min_device_trust=spec["min_device_trust"],
                max_risk_score=spec["max_risk_score"],
                priority=spec["priority"],
                is_enabled=True,
            )
        )
        created_count += 1
    db.commit()
    return created_count


def seed_demo_environment(
    db: Session,
    *,
    admin_email: str,
    admin_password: str,
    admin_name: str = "ZeroTrust Administrator",
    with_demo_users: bool = False,
    demo_password: str | None = None,
) -> dict[str, object]:
    """Idempotently seed baseline IAM, ABC Technologies resources, policies, and Admin account."""
    IAMService.seed_baseline_iam(db)
    PolicyEngineService.seed_baseline_resources(db)
    policies_created = _seed_baseline_policies(db)

    admin_user, admin_created = _ensure_user_with_role(
        db,
        email=admin_email,
        password=admin_password,
        full_name=admin_name,
        department="Security",
        role_name="Admin",
    )

    demo_accounts_created: list[str] = []
    if with_demo_users:
        effective_demo_pw = demo_password or admin_password
        demo_specs = [
            ("analyst@abctech.com", "SOC Security Analyst", "Security", "Security Analyst"),
            ("manager@abctech.com", "Department Manager", "Finance", "Manager"),
            ("employee@abctech.com", "Standard Employee", "Operations", "Employee"),
        ]
        for email, full_name, dept, role_name in demo_specs:
            _, was_created = _ensure_user_with_role(
                db,
                email=email,
                password=effective_demo_pw,
                full_name=full_name,
                department=dept,
                role_name=role_name,
            )
            if was_created:
                demo_accounts_created.append(email)

    return {
        "admin_email": admin_user.email,
        "admin_created": admin_created,
        "policies_created": policies_created,
        "demo_accounts_created": demo_accounts_created,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Bootstrap ZeroTrust Admin & optional demo data.")
    parser.add_argument(
        "--admin-email",
        default=os.getenv("ZEROTRUST_ADMIN_EMAIL", "admin@abctech.com"),
        help="Admin email address (default: ZEROTRUST_ADMIN_EMAIL or admin@abctech.com).",
    )
    parser.add_argument(
        "--admin-password",
        default=os.getenv("ZEROTRUST_ADMIN_PASSWORD", ""),
        help="Admin password (or set ZEROTRUST_ADMIN_PASSWORD).",
    )
    parser.add_argument(
        "--admin-name",
        default=os.getenv("ZEROTRUST_ADMIN_NAME", "ZeroTrust Administrator"),
        help="Admin display name.",
    )
    parser.add_argument(
        "--generate-password",
        action="store_true",
        help="Generate a random strong dev password if --admin-password is not supplied.",
    )
    parser.add_argument(
        "--with-demo-users",
        action="store_true",
        help="Also seed Security Analyst, Manager, and Employee demo accounts.",
    )
    args = parser.parse_args()

    password = args.admin_password.strip()
    generated = False
    if not password:
        if args.generate_password:
            password = _generate_strong_password()
            generated = True
        else:
            print(
                "Error: supply --admin-password, ZEROTRUST_ADMIN_PASSWORD, or --generate-password.",
                file=sys.stderr,
            )
            return 1

    with SessionLocal() as db:
        result = seed_demo_environment(
            db,
            admin_email=args.admin_email,
            admin_password=password,
            admin_name=args.admin_name,
            with_demo_users=args.with_demo_users,
        )

    print(f"Seed complete: admin={result['admin_email']} (created={result['admin_created']})")
    print(f"Baseline policies created: {result['policies_created']}")
    if result["demo_accounts_created"]:
        print(f"Demo accounts created: {', '.join(result['demo_accounts_created'])}")
    if generated and result["admin_created"]:
        print(f"Generated one-time dev password: {password}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
