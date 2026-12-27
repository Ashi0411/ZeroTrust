"""Risk Assessment Engine ORM model."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.enums import AccessDecision, RiskLevel
from app.database.base import Base, PortableJSON, UUIDPrimaryKeyMixin, utc_now


class RiskAssessment(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "risk_assessments"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    device_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("devices.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    access_request_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("access_requests.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    risk_level: Mapped[RiskLevel] = mapped_column(
        Enum(RiskLevel, name="risk_assessment_level", native_enum=False),
        nullable=False,
        index=True,
    )
    recommended_action: Mapped[AccessDecision] = mapped_column(
        Enum(AccessDecision, name="risk_recommended_action", native_enum=False),
        nullable=False,
        index=True,
    )
    factors: Mapped[list[dict[str, Any]]] = mapped_column(
        PortableJSON,
        default=list,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
        index=True,
    )
