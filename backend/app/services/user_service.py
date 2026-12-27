"""User Management business logic built on the Shared User Model and IAM roles.

Scope (per INTEGRATION_CONTRACT.md):
- Admin User CRUD, search/filter/sort/pagination, status management, and
  assigning/removing existing IAM roles (`user_roles`).
- Authenticated user self-service profile read/update (`full_name`, `department`).
- Employee self-registration and IAM role/permission definitions remain strictly
  owned by Minal's `feature/auth-iam` modules.
"""

import logging
import math
from uuid import UUID

from argon2 import PasswordHasher
from fastapi import status
from sqlalchemy import Select, asc, desc, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser
from app.core.enums import UserStatus
from app.core.exceptions import AppException
from app.database.base import utc_now
from app.models.auth import UserSession
from app.models.iam import Role, UserRole
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.user import (
    RoleSummary,
    SortOrder,
    UserCreateRequest,
    UserProfileResponse,
    UserProfileUpdateRequest,
    UserResponse,
    UserSortField,
    UserUpdateRequest,
)
from app.services.integrations import SecurityMonitoringServiceProtocol

logger = logging.getLogger("zerotrust.users")

# Argon2id password hasher (default variant in argon2-cffi).
_password_hasher = PasswordHasher()

_ADMIN_ROLE_NAME = "Admin"

_SORT_COLUMNS = {
    UserSortField.CREATED_AT: User.created_at,
    UserSortField.UPDATED_AT: User.updated_at,
    UserSortField.FULL_NAME: User.full_name,
    UserSortField.EMAIL: User.email,
    UserSortField.DEPARTMENT: User.department,
    UserSortField.STATUS: User.status,
    UserSortField.LAST_LOGIN_AT: User.last_login_at,
}


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(plain_password)


class UserManagementService:
    """Admin User Management and User Profile operations."""

    def __init__(
        self,
        monitoring_service: SecurityMonitoringServiceProtocol | None = None,
    ) -> None:
        self._monitoring = monitoring_service

    def set_monitoring_service(self, monitoring_service: SecurityMonitoringServiceProtocol) -> None:
        """Attach the live Security Monitoring service for append-only audit logging."""
        self._monitoring = monitoring_service

    def _emit_audit(
        self,
        db: Session,
        *,
        actor_id: UUID | None,
        action: str,
        target_id: UUID | str | None,
        metadata: dict | None = None,
    ) -> None:
        logger.info(
            action,
            extra={
                "extra_fields": {
                    "actor_user_id": str(actor_id) if actor_id else None,
                    "target_type": "user",
                    "target_id": str(target_id) if target_id else None,
                    **(metadata or {}),
                }
            },
        )
        if self._monitoring is not None:
            self._monitoring.record_audit_log(
                db,
                actor_id=actor_id,
                action=action,
                target_type="user",
                target_id=str(target_id) if target_id else None,
                metadata=metadata,
            )

    @staticmethod
    def _load_roles_by_user_ids(db: Session, user_ids: list[UUID]) -> dict[UUID, list[RoleSummary]]:
        if not user_ids:
            return {}
        rows = db.execute(
            select(UserRole.user_id, Role)
            .join(Role, Role.id == UserRole.role_id)
            .where(UserRole.user_id.in_(user_ids))
            .order_by(Role.name.asc())
        ).all()
        mapping: dict[UUID, list[RoleSummary]] = {uid: [] for uid in user_ids}
        for user_id, role in rows:
            mapping.setdefault(user_id, []).append(RoleSummary.model_validate(role))
        return mapping

    @staticmethod
    def _to_user_response(user: User, roles: list[RoleSummary]) -> UserResponse:
        return UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            department=user.department,
            status=user.status,
            mfa_enabled=user.mfa_enabled,
            failed_login_attempts=user.failed_login_attempts,
            locked_until=user.locked_until,
            last_login_at=user.last_login_at,
            created_at=user.created_at,
            updated_at=user.updated_at,
            roles=roles,
        )

    @staticmethod
    def _get_user_or_404(db: Session, user_id: UUID) -> User:
        user = db.get(User, user_id)
        if user is None:
            raise AppException(
                code="USER_NOT_FOUND",
                message="User not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return user

    @staticmethod
    def _user_has_admin_role(db: Session, user_id: UUID) -> bool:
        exists_stmt = (
            select(UserRole.user_id)
            .join(Role, Role.id == UserRole.role_id)
            .where(
                UserRole.user_id == user_id,
                func.lower(Role.name) == _ADMIN_ROLE_NAME.lower(),
            )
            .limit(1)
        )
        return db.scalar(exists_stmt) is not None

    @staticmethod
    def _count_other_active_admins(db: Session, exclude_user_id: UUID) -> int:
        count_stmt = (
            select(func.count(func.distinct(User.id)))
            .join(UserRole, UserRole.user_id == User.id)
            .join(Role, Role.id == UserRole.role_id)
            .where(
                User.id != exclude_user_id,
                User.status == UserStatus.ACTIVE,
                func.lower(Role.name) == _ADMIN_ROLE_NAME.lower(),
            )
        )
        return int(db.scalar(count_stmt) or 0)

    def _ensure_not_last_active_admin(self, db: Session, user: User) -> None:
        if user.status == UserStatus.ACTIVE and self._user_has_admin_role(db, user.id):
            if self._count_other_active_admins(db, exclude_user_id=user.id) == 0:
                raise AppException(
                    code="LAST_ACTIVE_ADMIN",
                    message="Cannot deactivate, suspend, delete, or demote the last active Admin account.",
                    status_code=status.HTTP_409_CONFLICT,
                )

    @staticmethod
    def _revoke_active_sessions(db: Session, user_id: UUID) -> None:
        db.execute(
            update(UserSession)
            .where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
            .values(revoked_at=utc_now())
        )

    def list_users(
        self,
        db: Session,
        *,
        search: str | None = None,
        role: str | None = None,
        department: str | None = None,
        user_status: UserStatus | None = None,
        sort_by: UserSortField = UserSortField.CREATED_AT,
        sort_order: SortOrder = SortOrder.DESC,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[UserResponse]:
        base_stmt: Select[tuple[User]] = select(User)

        if search and search.strip():
            pattern = f"%{search.strip()}%"
            base_stmt = base_stmt.where(
                or_(User.email.ilike(pattern), User.full_name.ilike(pattern))
            )

        if department and department.strip():
            base_stmt = base_stmt.where(func.lower(User.department) == department.strip().lower())

        if user_status is not None:
            base_stmt = base_stmt.where(User.status == user_status)

        if role and role.strip():
            role_filter = role.strip()
            role_subquery = select(UserRole.user_id).join(Role, Role.id == UserRole.role_id)
            try:
                parsed_role_id = UUID(role_filter)
                role_subquery = role_subquery.where(Role.id == parsed_role_id)
            except ValueError:
                role_subquery = role_subquery.where(func.lower(Role.name) == role_filter.lower())
            base_stmt = base_stmt.where(User.id.in_(role_subquery))

        total = int(db.scalar(select(func.count()).select_from(base_stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0

        sort_column = _SORT_COLUMNS[sort_by]
        order_expr = asc(sort_column) if sort_order == SortOrder.ASC else desc(sort_column)
        offset = (page - 1) * page_size

        users = list(
            db.scalars(
                base_stmt.order_by(order_expr, asc(User.id)).offset(offset).limit(page_size)
            ).all()
        )
        roles_map = self._load_roles_by_user_ids(db, [u.id for u in users])
        items = [self._to_user_response(u, roles_map.get(u.id, [])) for u in users]

        return PaginatedResponse[UserResponse](
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def get_user(self, db: Session, user_id: UUID) -> UserResponse:
        user = self._get_user_or_404(db, user_id)
        roles = self._load_roles_by_user_ids(db, [user.id]).get(user.id, [])
        return self._to_user_response(user, roles)

    def get_own_profile(self, db: Session, current_user: CurrentUser) -> UserProfileResponse:
        user = self._get_user_or_404(db, current_user.user.id)
        roles = self._load_roles_by_user_ids(db, [user.id]).get(user.id, [])
        return UserProfileResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            department=user.department,
            status=user.status,
            mfa_enabled=user.mfa_enabled,
            last_login_at=user.last_login_at,
            created_at=user.created_at,
            updated_at=user.updated_at,
            roles=roles,
            permissions=list(current_user.permissions),
        )

    def update_own_profile(
        self,
        db: Session,
        current_user: CurrentUser,
        payload: UserProfileUpdateRequest,
    ) -> UserProfileResponse:
        user = self._get_user_or_404(db, current_user.user.id)
        fields_set = payload.model_fields_set

        if "full_name" in fields_set and payload.full_name is not None:
            user.full_name = payload.full_name
        if "department" in fields_set:
            user.department = payload.department

        db.commit()
        db.refresh(user)

        self._emit_audit(
            db,
            actor_id=user.id,
            action="user_profile_updated",
            target_id=user.id,
            metadata={"updated_fields": sorted(fields_set)},
        )
        return self.get_own_profile(db, current_user)

    def create_user(
        self,
        db: Session,
        payload: UserCreateRequest,
        *,
        actor_id: UUID,
    ) -> UserResponse:
        existing = db.scalar(select(User.id).where(func.lower(User.email) == payload.email))
        if existing is not None:
            raise AppException(
                code="EMAIL_ALREADY_EXISTS",
                message="A user with this email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            )

        unique_role_ids = list(dict.fromkeys(payload.role_ids))
        roles_by_id: dict[UUID, Role] = {}
        if unique_role_ids:
            found_roles = list(db.scalars(select(Role).where(Role.id.in_(unique_role_ids))).all())
            roles_by_id = {r.id: r for r in found_roles}
            missing = [str(rid) for rid in unique_role_ids if rid not in roles_by_id]
            if missing:
                raise AppException(
                    code="ROLE_NOT_FOUND",
                    message="One or more specified IAM roles do not exist.",
                    status_code=status.HTTP_404_NOT_FOUND,
                    details={"missing_role_ids": missing},
                )

        user = User(
            email=payload.email,
            password_hash=hash_password(payload.password),
            full_name=payload.full_name,
            department=payload.department,
            status=payload.status,
        )
        db.add(user)
        try:
            db.flush()
            for role_id in unique_role_ids:
                db.add(UserRole(user_id=user.id, role_id=role_id, assigned_by=actor_id))
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise AppException(
                code="EMAIL_ALREADY_EXISTS",
                message="A user with this email address already exists.",
                status_code=status.HTTP_409_CONFLICT,
            ) from exc

        db.refresh(user)
        self._emit_audit(
            db,
            actor_id=actor_id,
            action="admin_user_created",
            target_id=user.id,
            metadata={"role_ids": [str(rid) for rid in unique_role_ids], "status": user.status.value},
        )
        roles = self._load_roles_by_user_ids(db, [user.id]).get(user.id, [])
        return self._to_user_response(user, roles)

    def update_user(
        self,
        db: Session,
        user_id: UUID,
        payload: UserUpdateRequest,
        *,
        actor_id: UUID,
    ) -> UserResponse:
        user = self._get_user_or_404(db, user_id)
        fields_set = payload.model_fields_set

        if "status" in fields_set and payload.status is not None and payload.status != user.status:
            if user.id == actor_id and payload.status != UserStatus.ACTIVE:
                raise AppException(
                    code="CANNOT_MODIFY_OWN_STATUS",
                    message="Administrators cannot deactivate or suspend their own account.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            if payload.status != UserStatus.ACTIVE:
                self._ensure_not_last_active_admin(db, user)
                self._revoke_active_sessions(db, user.id)
            else:
                user.failed_login_attempts = 0
                user.locked_until = None
            user.status = payload.status

        if "full_name" in fields_set and payload.full_name is not None:
            user.full_name = payload.full_name

        if "department" in fields_set:
            user.department = payload.department

        if "password" in fields_set and payload.password is not None:
            user.password_hash = hash_password(payload.password)
            self._revoke_active_sessions(db, user.id)

        db.commit()
        db.refresh(user)

        self._emit_audit(
            db,
            actor_id=actor_id,
            action="admin_user_updated",
            target_id=user.id,
            metadata={
                "updated_fields": sorted(f for f in fields_set if f != "password"),
                "password_changed": "password" in fields_set and payload.password is not None,
            },
        )
        roles = self._load_roles_by_user_ids(db, [user.id]).get(user.id, [])
        return self._to_user_response(user, roles)

    def delete_user(self, db: Session, user_id: UUID, *, actor_id: UUID) -> None:
        user = self._get_user_or_404(db, user_id)
        if user.id == actor_id:
            raise AppException(
                code="CANNOT_DELETE_SELF",
                message="Administrators cannot delete their own account.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        self._ensure_not_last_active_admin(db, user)

        self._revoke_active_sessions(db, user.id)
        db.delete(user)
        db.commit()

        self._emit_audit(
            db,
            actor_id=actor_id,
            action="admin_user_deleted",
            target_id=user_id,
        )

    def activate_user(self, db: Session, user_id: UUID, *, actor_id: UUID) -> UserResponse:
        user = self._get_user_or_404(db, user_id)
        previous_status = user.status
        user.status = UserStatus.ACTIVE
        user.failed_login_attempts = 0
        user.locked_until = None
        db.commit()
        db.refresh(user)

        self._emit_audit(
            db,
            actor_id=actor_id,
            action="admin_user_activated",
            target_id=user.id,
            metadata={"previous_status": previous_status.value, "new_status": user.status.value},
        )
        roles = self._load_roles_by_user_ids(db, [user.id]).get(user.id, [])
        return self._to_user_response(user, roles)

    def deactivate_user(self, db: Session, user_id: UUID, *, actor_id: UUID) -> UserResponse:
        user = self._get_user_or_404(db, user_id)
        if user.id == actor_id:
            raise AppException(
                code="CANNOT_DEACTIVATE_SELF",
                message="Administrators cannot deactivate their own account.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        self._ensure_not_last_active_admin(db, user)

        previous_status = user.status
        user.status = UserStatus.INACTIVE
        self._revoke_active_sessions(db, user.id)
        db.commit()
        db.refresh(user)

        self._emit_audit(
            db,
            actor_id=actor_id,
            action="admin_user_deactivated",
            target_id=user.id,
            metadata={"previous_status": previous_status.value, "new_status": user.status.value},
        )
        roles = self._load_roles_by_user_ids(db, [user.id]).get(user.id, [])
        return self._to_user_response(user, roles)

    def assign_role(
        self,
        db: Session,
        user_id: UUID,
        role_id: UUID,
        *,
        actor_id: UUID,
    ) -> UserResponse:
        user = self._get_user_or_404(db, user_id)
        role = db.get(Role, role_id)
        if role is None:
            raise AppException(
                code="ROLE_NOT_FOUND",
                message="IAM role not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        existing = db.get(UserRole, (user.id, role.id))
        if existing is not None:
            raise AppException(
                code="ROLE_ALREADY_ASSIGNED",
                message="User already holds the specified IAM role.",
                status_code=status.HTTP_409_CONFLICT,
            )

        db.add(UserRole(user_id=user.id, role_id=role.id, assigned_by=actor_id))
        db.commit()

        self._emit_audit(
            db,
            actor_id=actor_id,
            action="admin_user_role_assigned",
            target_id=user.id,
            metadata={"role_id": str(role.id), "role_name": role.name},
        )
        roles = self._load_roles_by_user_ids(db, [user.id]).get(user.id, [])
        return self._to_user_response(user, roles)

    def remove_role(
        self,
        db: Session,
        user_id: UUID,
        role_id: UUID,
        *,
        actor_id: UUID,
    ) -> UserResponse:
        user = self._get_user_or_404(db, user_id)
        role = db.get(Role, role_id)
        if role is None:
            raise AppException(
                code="ROLE_NOT_FOUND",
                message="IAM role not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        assignment = db.get(UserRole, (user.id, role.id))
        if assignment is None:
            raise AppException(
                code="ROLE_NOT_ASSIGNED",
                message="User does not hold the specified IAM role.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        if role.name.lower() == _ADMIN_ROLE_NAME.lower():
            if user.id == actor_id:
                raise AppException(
                    code="CANNOT_REMOVE_OWN_ADMIN_ROLE",
                    message="Administrators cannot remove their own Admin role.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            self._ensure_not_last_active_admin(db, user)

        db.delete(assignment)
        db.commit()

        self._emit_audit(
            db,
            actor_id=actor_id,
            action="admin_user_role_removed",
            target_id=user.id,
            metadata={"role_id": str(role.id), "role_name": role.name},
        )
        roles = self._load_roles_by_user_ids(db, [user.id]).get(user.id, [])
        return self._to_user_response(user, roles)


user_service = UserManagementService()
