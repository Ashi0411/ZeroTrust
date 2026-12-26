"""IAM (RBAC) service: roles, permissions, mappings, seeding, and escalation guards."""

import logging
from uuid import UUID

from fastapi import status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.models.iam import Permission, Role, RolePermission, UserRole
from app.schemas.iam import (
    PermissionCreateRequest,
    PermissionOut,
    RoleCreateRequest,
    RoleOut,
    RoleUpdateRequest,
)

logger = logging.getLogger("zerotrust.iam")

# Role privilege ranks used for privilege escalation prevention.
ROLE_RANK: dict[str, int] = {
    "Admin": 100,
    "Security Analyst": 70,
    "Manager": 50,
    "Employee": 10,
}

BASELINE_ROLES: list[tuple[str, str]] = [
    ("Admin", "Full ZeroTrust platform administrator."),
    ("Security Analyst", "Monitors security events, risk assessments, devices, and UBA."),
    ("Manager", "Department manager with access to HR, Finance, Documents, and Projects."),
    ("Employee", "Standard least-privilege company employee."),
]

BASELINE_PERMISSIONS: list[tuple[str, str, str, str]] = [
    ("iam:manage", "iam", "manage", "Create, update, and delete IAM roles and permissions."),
    ("iam:read", "iam", "read", "View IAM roles and permissions."),
    ("users:manage", "users", "manage", "Admin user CRUD and role assignment."),
    ("users:read", "users", "read", "View user directory."),
    ("devices:manage", "devices", "manage", "Approve, untrust, or revoke devices."),
    ("devices:read", "devices", "read", "View device trust inventory."),
    ("risk:manage", "risk", "manage", "Acknowledge risk alerts and trigger evaluations."),
    ("risk:read", "risk", "read", "View risk assessments and analytics."),
    ("analytics:read", "analytics", "read", "View User Behaviour Analytics and anomalies."),
    ("security:manage", "security", "manage", "Acknowledge and resolve security alerts."),
    ("security:read", "security", "read", "View security events, alerts, and audit logs."),
    ("policies:manage", "policies", "manage", "Create, update, enable, or disable access policies."),
    ("policies:read", "policies", "read", "View dynamic Zero Trust access policies."),
    ("resource:hr:access", "resource", "access", "Access ABC Technologies HR Management Portal."),
    (
        "resource:finance:access",
        "resource",
        "access",
        "Access ABC Technologies Finance Management Portal.",
    ),
    (
        "resource:it_admin:access",
        "resource",
        "access",
        "Access ABC Technologies IT Administration Portal.",
    ),
    (
        "resource:documents:access",
        "resource",
        "access",
        "Access ABC Technologies Internal Confidential Documents.",
    ),
    (
        "resource:projects:access",
        "resource",
        "access",
        "Access ABC Technologies Project Management Portal.",
    ),
]

BASELINE_ROLE_PERMISSIONS: dict[str, list[str]] = {
    "Admin": [code for code, *_ in BASELINE_PERMISSIONS],
    "Security Analyst": [
        "iam:read",
        "devices:read",
        "devices:manage",
        "risk:read",
        "risk:manage",
        "analytics:read",
        "security:read",
        "security:manage",
        "policies:read",
        "resource:documents:access",
        "resource:projects:access",
    ],
    "Manager": [
        "users:read",
        "devices:read",
        "resource:hr:access",
        "resource:finance:access",
        "resource:documents:access",
        "resource:projects:access",
    ],
    "Employee": [
        "resource:documents:access",
        "resource:projects:access",
    ],
}


class IAMService:
    """Centralized RBAC role/permission management and authorization lookups."""

    @staticmethod
    def seed_baseline_iam(db: Session) -> None:
        """Idempotently seed baseline roles, permissions, and role-permission mappings."""
        roles_by_name: dict[str, Role] = {r.name: r for r in db.scalars(select(Role)).all()}
        for name, description in BASELINE_ROLES:
            if name not in roles_by_name:
                role = Role(name=name, description=description, is_system=True)
                db.add(role)
                db.flush()
                roles_by_name[name] = role

        perms_by_code: dict[str, Permission] = {p.code: p for p in db.scalars(select(Permission)).all()}
        for code, resource_type, action, description in BASELINE_PERMISSIONS:
            if code not in perms_by_code:
                perm = Permission(
                    code=code,
                    resource_type=resource_type,
                    action=action,
                    description=description,
                )
                db.add(perm)
                db.flush()
                perms_by_code[code] = perm

        existing_pairs = set(db.execute(select(RolePermission.role_id, RolePermission.permission_id)).all())
        for role_name, perm_codes in BASELINE_ROLE_PERMISSIONS.items():
            role = roles_by_name[role_name]
            for perm_code in perm_codes:
                perm = perms_by_code[perm_code]
                if (role.id, perm.id) not in existing_pairs:
                    db.add(RolePermission(role_id=role.id, permission_id=perm.id))
                    existing_pairs.add((role.id, perm.id))

        db.commit()

    @staticmethod
    def get_user_permissions(db: Session, user_id: UUID) -> list[str]:
        stmt = (
            select(Permission.code)
            .join(RolePermission, RolePermission.permission_id == Permission.id)
            .join(UserRole, UserRole.role_id == RolePermission.role_id)
            .where(UserRole.user_id == user_id)
            .distinct()
            .order_by(Permission.code.asc())
        )
        return list(db.scalars(stmt).all())

    @staticmethod
    def _role_permissions(db: Session, role_id: UUID) -> list[PermissionOut]:
        stmt = (
            select(Permission)
            .join(RolePermission, RolePermission.permission_id == Permission.id)
            .where(RolePermission.role_id == role_id)
            .order_by(Permission.code.asc())
        )
        return [PermissionOut.model_validate(p) for p in db.scalars(stmt).all()]

    @classmethod
    def _to_role_out(cls, db: Session, role: Role) -> RoleOut:
        return RoleOut(
            id=role.id,
            name=role.name,
            description=role.description,
            is_system=role.is_system,
            permissions=cls._role_permissions(db, role.id),
            created_at=role.created_at,
        )

    @staticmethod
    def _actor_max_rank(actor_roles: list[str]) -> int:
        return max((ROLE_RANK.get(r, 20) for r in actor_roles), default=0)

    @classmethod
    def _guard_role_escalation(cls, actor_roles: list[str], target_role: Role) -> None:
        """Prevent lower-privilege actors from modifying higher-privilege or Admin roles."""
        if "Admin" in actor_roles:
            return
        actor_rank = cls._actor_max_rank(actor_roles)
        target_rank = ROLE_RANK.get(target_role.name, 20)
        if target_role.name == "Admin" or target_rank >= actor_rank:
            raise AppException(
                code="PRIVILEGE_ESCALATION_BLOCKED",
                message="You cannot modify a role with equal or higher privilege.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

    @classmethod
    def list_roles(cls, db: Session) -> list[RoleOut]:
        roles = db.scalars(select(Role).order_by(Role.name.asc())).all()
        return [cls._to_role_out(db, role) for role in roles]

    @classmethod
    def create_role(cls, db: Session, payload: RoleCreateRequest) -> RoleOut:
        clean_name = payload.name.strip()
        existing = db.scalar(select(Role).where(Role.name == clean_name))
        if existing is not None:
            raise AppException(
                code="ROLE_ALREADY_EXISTS",
                message="A role with this name already exists.",
                status_code=status.HTTP_409_CONFLICT,
            )
        role = Role(
            name=clean_name,
            description=payload.description.strip() if payload.description else None,
            is_system=False,
        )
        db.add(role)
        db.commit()
        db.refresh(role)
        logger.info("iam_role_created", extra={"extra_fields": {"role_id": str(role.id), "name": role.name}})
        return cls._to_role_out(db, role)

    @classmethod
    def update_role(
        cls,
        db: Session,
        role_id: UUID,
        payload: RoleUpdateRequest,
        *,
        actor_roles: list[str],
    ) -> RoleOut:
        role = db.get(Role, role_id)
        if role is None:
            raise AppException(
                code="ROLE_NOT_FOUND",
                message="Role not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        cls._guard_role_escalation(actor_roles, role)

        if payload.name is not None:
            new_name = payload.name.strip()
            if role.is_system and new_name != role.name:
                raise AppException(
                    code="SYSTEM_ROLE_IMMUTABLE",
                    message="Built-in system roles cannot be renamed.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            conflict = db.scalar(select(Role).where(Role.name == new_name, Role.id != role.id))
            if conflict is not None:
                raise AppException(
                    code="ROLE_ALREADY_EXISTS",
                    message="A role with this name already exists.",
                    status_code=status.HTTP_409_CONFLICT,
                )
            role.name = new_name

        if payload.description is not None:
            role.description = payload.description.strip()

        db.commit()
        db.refresh(role)
        return cls._to_role_out(db, role)

    @classmethod
    def delete_role(cls, db: Session, role_id: UUID, *, actor_roles: list[str]) -> None:
        role = db.get(Role, role_id)
        if role is None:
            raise AppException(
                code="ROLE_NOT_FOUND",
                message="Role not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        cls._guard_role_escalation(actor_roles, role)
        if role.is_system:
            raise AppException(
                code="SYSTEM_ROLE_PROTECTED",
                message="Built-in system roles cannot be deleted.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        db.delete(role)
        db.commit()

    @staticmethod
    def list_permissions(db: Session) -> list[PermissionOut]:
        perms = db.scalars(select(Permission).order_by(Permission.code.asc())).all()
        return [PermissionOut.model_validate(p) for p in perms]

    @staticmethod
    def create_permission(db: Session, payload: PermissionCreateRequest) -> PermissionOut:
        clean_code = payload.code.strip().lower()
        existing = db.scalar(select(Permission).where(Permission.code == clean_code))
        if existing is not None:
            raise AppException(
                code="PERMISSION_ALREADY_EXISTS",
                message="A permission with this code already exists.",
                status_code=status.HTTP_409_CONFLICT,
            )
        perm = Permission(
            code=clean_code,
            resource_type=payload.resource_type.strip().lower(),
            action=payload.action.strip().lower(),
            description=payload.description.strip() if payload.description else None,
        )
        db.add(perm)
        db.commit()
        db.refresh(perm)
        return PermissionOut.model_validate(perm)

    @classmethod
    def assign_permissions_to_role(
        cls,
        db: Session,
        role_id: UUID,
        permission_ids: list[UUID],
        *,
        actor_roles: list[str],
        actor_permissions: list[str],
    ) -> RoleOut:
        role = db.get(Role, role_id)
        if role is None:
            raise AppException(
                code="ROLE_NOT_FOUND",
                message="Role not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        cls._guard_role_escalation(actor_roles, role)

        perms = db.scalars(select(Permission).where(Permission.id.in_(permission_ids))).all()
        if len(perms) != len(set(permission_ids)):
            raise AppException(
                code="PERMISSION_NOT_FOUND",
                message="One or more permission IDs do not exist.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        # Non-admins cannot grant permissions they do not themselves hold.
        if "Admin" not in actor_roles:
            actor_perm_set = set(actor_permissions)
            for perm in perms:
                if perm.code not in actor_perm_set:
                    raise AppException(
                        code="PRIVILEGE_ESCALATION_BLOCKED",
                        message="Cannot assign permissions that you do not possess.",
                        status_code=status.HTTP_403_FORBIDDEN,
                    )

        existing = set(
            db.scalars(select(RolePermission.permission_id).where(RolePermission.role_id == role.id)).all()
        )
        for perm in perms:
            if perm.id not in existing:
                db.add(RolePermission(role_id=role.id, permission_id=perm.id))
                existing.add(perm.id)

        db.commit()
        return cls._to_role_out(db, role)

    @classmethod
    def remove_permission_from_role(
        cls,
        db: Session,
        role_id: UUID,
        permission_id: UUID,
        *,
        actor_roles: list[str],
    ) -> RoleOut:
        role = db.get(Role, role_id)
        if role is None:
            raise AppException(
                code="ROLE_NOT_FOUND",
                message="Role not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        cls._guard_role_escalation(actor_roles, role)

        result = db.execute(
            delete(RolePermission).where(
                RolePermission.role_id == role.id,
                RolePermission.permission_id == permission_id,
            )
        )
        if result.rowcount == 0:
            raise AppException(
                code="ROLE_PERMISSION_NOT_FOUND",
                message="Permission is not assigned to this role.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        db.commit()
        return cls._to_role_out(db, role)
