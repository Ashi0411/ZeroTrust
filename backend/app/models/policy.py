"""Protected resources, dynamic access policies, and access request decision history."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import (
    AccessDecision,
    DeviceTrustStatus,
    ResourceSensitivity,
    RiskLevel,
)
from app.database.base import Base, PortableJSON, TimestampMixin, UUIDPrimaryKeyMixin, utc_now


class Resource(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "resources"

    code: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    department: Mapped[str] = mapped_column(String(100), nullable=False)
    sensitivity: Mapped[ResourceSensitivity] = mapped_column(
        Enum(ResourceSensitivity, name="resource_sensitivity", native_enum=False),
        default=ResourceSensitivity.MEDIUM,
        nullable=False,
    )
    required_permission: Mapped[str] = mapped_column(String(120), nullable=False)
    min_device_trust: Mapped[DeviceTrustStatus] = mapped_column(
        Enum(DeviceTrustStatus, name="device_trust_status", native_enum=False),
        default=DeviceTrustStatus.TRUSTED,
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class AccessPolicy(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "access_policies"

    name: Mapped[str] = mapped_column(String(150), nullable=False)
    resource_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("resources.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    allowed_roles: Mapped[list[str]] = mapped_column(PortableJSON, default=list, nullable=False)
    required_permission: Mapped[str | None] = mapped_column(String(120), nullable=True)
    min_device_trust: Mapped[DeviceTrustStatus] = mapped_column(
        Enum(DeviceTrustStatus, name="policy_min_device_trust", native_enum=False),
        default=DeviceTrustStatus.TRUSTED,
        nullable=False,
    )
    max_risk_score: Mapped[int] = mapped_column(Integer, default=69, nullable=False)
    allowed_hours_start: Mapped[int | None] = mapped_column(Integer, nullable=True)
    allowed_hours_end: Mapped[int | None] = mapped_column(Integer, nullable=True)
    priority: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class AccessRequest(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "access_requests"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    session_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("sessions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    # FK constraint to `devices.id` will be added once the `devices` table migration lands.
    device_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        nullable=True,
        index=True,
    )
    resource_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("resources.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    decision: Mapped[AccessDecision] = mapped_column(
        Enum(AccessDecision, name="access_decision", native_enum=False),
        nullable=False,
        index=True,
    )
    risk_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    risk_level: Mapped[RiskLevel | None] = mapped_column(
        Enum(RiskLevel, name="risk_level", native_enum=False),
        nullable=True,
    )
    reasons: Mapped[list[str]] = mapped_column(PortableJSON, default=list, nullable=False)
    evaluated_policy_ids: Mapped[list[Any]] = mapped_column(PortableJSON, default=list, nullable=False)
    step_up_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
