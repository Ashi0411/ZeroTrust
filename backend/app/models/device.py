"""Device Trust ORM models: devices and device_verification_history.

Web-only honesty note: browser clients can only supply web/HTTP metadata
(client_device_uuid, User-Agent, OS family hint, browser, IP address).
Endpoint security posture fields stored in `posture_snapshot` are explicitly
marked `is_simulated: true` and do not inspect native OS or antivirus software.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import DeviceTrustStatus
from app.database.base import Base, PortableJSON, UUIDPrimaryKeyMixin, utc_now


class Device(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "devices"
    __table_args__ = (
        UniqueConstraint("user_id", "client_device_uuid", name="uq_devices_user_client_uuid"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    client_device_uuid: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    device_type: Mapped[str] = mapped_column(String(40), default="Browser", nullable=False)
    os_family: Mapped[str] = mapped_column(String(40), default="Unknown", nullable=False, index=True)
    os_version: Mapped[str | None] = mapped_column(String(80), nullable=True)
    browser: Mapped[str | None] = mapped_column(String(80), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    network_zone: Mapped[str | None] = mapped_column(String(120), nullable=True)
    trust_status: Mapped[DeviceTrustStatus] = mapped_column(
        Enum(DeviceTrustStatus, name="device_trust_status", native_enum=False),
        default=DeviceTrustStatus.PENDING,
        nullable=False,
        index=True,
    )
    trust_score: Mapped[int] = mapped_column(Integer, default=45, nullable=False)
    posture_snapshot: Mapped[dict[str, Any]] = mapped_column(
        PortableJSON,
        default=dict,
        nullable=False,
    )
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )


class DeviceVerificationHistory(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "device_verification_history"

    device_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("devices.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    previous_status: Mapped[DeviceTrustStatus | None] = mapped_column(
        Enum(DeviceTrustStatus, name="device_prev_trust_status", native_enum=False),
        nullable=True,
    )
    new_status: Mapped[DeviceTrustStatus] = mapped_column(
        Enum(DeviceTrustStatus, name="device_new_trust_status", native_enum=False),
        nullable=False,
    )
    changed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
        index=True,
    )
