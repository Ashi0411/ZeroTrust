"""Add Device Trust, Risk Assessment, Security Events, and unified Security Alerts tables.

Revision ID: 0002_device_risk_alerts
Revises: 0001_initial_foundation
Create Date: 2026-12-25 03:35:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0002_device_risk_alerts"
down_revision: str | None = "0001_initial_foundation"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PortableJSON = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "devices",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("client_device_uuid", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("device_type", sa.String(length=40), nullable=False, server_default="Browser"),
        sa.Column("os_family", sa.String(length=40), nullable=False, server_default="Unknown"),
        sa.Column("os_version", sa.String(length=80), nullable=True),
        sa.Column("browser", sa.String(length=80), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("network_zone", sa.String(length=120), nullable=True),
        sa.Column(
            "trust_status",
            sa.Enum(
                "TRUSTED", "PENDING", "UNTRUSTED", "REVOKED", name="device_trust_status", native_enum=False
            ),
            nullable=False,
            server_default="PENDING",
        ),
        sa.Column("trust_score", sa.Integer(), nullable=False, server_default="45"),
        sa.Column("posture_snapshot", PortableJSON, nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "client_device_uuid", name="uq_devices_user_client_uuid"),
    )
    op.create_index("ix_devices_user_id", "devices", ["user_id"], unique=False)
    op.create_index("ix_devices_client_device_uuid", "devices", ["client_device_uuid"], unique=False)
    op.create_index("ix_devices_os_family", "devices", ["os_family"], unique=False)
    op.create_index("ix_devices_trust_status", "devices", ["trust_status"], unique=False)
    op.create_index("ix_devices_last_seen_at", "devices", ["last_seen_at"], unique=False)

    op.create_table(
        "device_verification_history",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "device_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "previous_status",
            sa.Enum(
                "TRUSTED",
                "PENDING",
                "UNTRUSTED",
                "REVOKED",
                name="device_prev_trust_status",
                native_enum=False,
            ),
            nullable=True,
        ),
        sa.Column(
            "new_status",
            sa.Enum(
                "TRUSTED",
                "PENDING",
                "UNTRUSTED",
                "REVOKED",
                name="device_new_trust_status",
                native_enum=False,
            ),
            nullable=False,
        ),
        sa.Column(
            "changed_by",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("reason", sa.String(length=500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_device_verification_history_device_id",
        "device_verification_history",
        ["device_id"],
        unique=False,
    )
    op.create_index(
        "ix_device_verification_history_created_at",
        "device_verification_history",
        ["created_at"],
        unique=False,
    )

    op.create_table(
        "risk_assessments",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "device_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "access_request_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("access_requests.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column(
            "risk_level",
            sa.Enum("LOW", "MEDIUM", "HIGH", "CRITICAL", name="risk_assessment_level", native_enum=False),
            nullable=False,
        ),
        sa.Column(
            "recommended_action",
            sa.Enum("ALLOW", "STEP_UP_MFA", "DENY", name="risk_recommended_action", native_enum=False),
            nullable=False,
        ),
        sa.Column("factors", PortableJSON, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_risk_assessments_user_id", "risk_assessments", ["user_id"], unique=False)
    op.create_index("ix_risk_assessments_device_id", "risk_assessments", ["device_id"], unique=False)
    op.create_index(
        "ix_risk_assessments_access_request_id", "risk_assessments", ["access_request_id"], unique=False
    )
    op.create_index("ix_risk_assessments_risk_level", "risk_assessments", ["risk_level"], unique=False)
    op.create_index(
        "ix_risk_assessments_recommended_action", "risk_assessments", ["recommended_action"], unique=False
    )
    op.create_index("ix_risk_assessments_created_at", "risk_assessments", ["created_at"], unique=False)

    op.create_table(
        "security_events",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("event_type", sa.String(length=80), nullable=False),
        sa.Column("severity", sa.String(length=20), nullable=False),
        sa.Column(
            "user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column(
            "device_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "resource_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("resources.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "decision",
            sa.Enum("ALLOW", "STEP_UP_MFA", "DENY", name="event_access_decision", native_enum=False),
            nullable=True,
        ),
        sa.Column("summary", sa.String(length=500), nullable=False),
        sa.Column("details", PortableJSON, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_security_events_event_type", "security_events", ["event_type"], unique=False)
    op.create_index("ix_security_events_severity", "security_events", ["severity"], unique=False)
    op.create_index("ix_security_events_user_id", "security_events", ["user_id"], unique=False)
    op.create_index("ix_security_events_device_id", "security_events", ["device_id"], unique=False)
    op.create_index("ix_security_events_resource_id", "security_events", ["resource_id"], unique=False)
    op.create_index("ix_security_events_created_at", "security_events", ["created_at"], unique=False)

    op.create_table(
        "security_alerts",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "source",
            sa.Enum("RISK", "UBA", "PDP", "AUTH", name="alert_source", native_enum=False),
            nullable=False,
        ),
        sa.Column("severity", sa.String(length=20), nullable=False),
        sa.Column(
            "status",
            sa.Enum("OPEN", "ACKNOWLEDGED", "RESOLVED", name="alert_status", native_enum=False),
            nullable=False,
            server_default="OPEN",
        ),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column(
            "user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column(
            "related_event_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("security_events.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "related_assessment_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("risk_assessments.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "acknowledged_by",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_security_alerts_source", "security_alerts", ["source"], unique=False)
    op.create_index("ix_security_alerts_severity", "security_alerts", ["severity"], unique=False)
    op.create_index("ix_security_alerts_status", "security_alerts", ["status"], unique=False)
    op.create_index("ix_security_alerts_user_id", "security_alerts", ["user_id"], unique=False)
    op.create_index(
        "ix_security_alerts_related_event_id", "security_alerts", ["related_event_id"], unique=False
    )
    op.create_index(
        "ix_security_alerts_related_assessment_id",
        "security_alerts",
        ["related_assessment_id"],
        unique=False,
    )
    op.create_index("ix_security_alerts_created_at", "security_alerts", ["created_at"], unique=False)

    # Complete deferred FK constraints on `sessions.device_id` and `access_requests.device_id`.
    with op.batch_alter_table("sessions") as batch_op:
        batch_op.create_foreign_key(
            "fk_sessions_device_id_devices",
            "devices",
            ["device_id"],
            ["id"],
            ondelete="SET NULL",
        )

    with op.batch_alter_table("access_requests") as batch_op:
        batch_op.create_foreign_key(
            "fk_access_requests_device_id_devices",
            "devices",
            ["device_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("access_requests") as batch_op:
        batch_op.drop_constraint("fk_access_requests_device_id_devices", type_="foreignkey")

    with op.batch_alter_table("sessions") as batch_op:
        batch_op.drop_constraint("fk_sessions_device_id_devices", type_="foreignkey")

    op.drop_index("ix_security_alerts_created_at", table_name="security_alerts")
    op.drop_index("ix_security_alerts_related_assessment_id", table_name="security_alerts")
    op.drop_index("ix_security_alerts_related_event_id", table_name="security_alerts")
    op.drop_index("ix_security_alerts_user_id", table_name="security_alerts")
    op.drop_index("ix_security_alerts_status", table_name="security_alerts")
    op.drop_index("ix_security_alerts_severity", table_name="security_alerts")
    op.drop_index("ix_security_alerts_source", table_name="security_alerts")
    op.drop_table("security_alerts")

    op.drop_index("ix_security_events_created_at", table_name="security_events")
    op.drop_index("ix_security_events_resource_id", table_name="security_events")
    op.drop_index("ix_security_events_device_id", table_name="security_events")
    op.drop_index("ix_security_events_user_id", table_name="security_events")
    op.drop_index("ix_security_events_severity", table_name="security_events")
    op.drop_index("ix_security_events_event_type", table_name="security_events")
    op.drop_table("security_events")

    op.drop_index("ix_risk_assessments_created_at", table_name="risk_assessments")
    op.drop_index("ix_risk_assessments_recommended_action", table_name="risk_assessments")
    op.drop_index("ix_risk_assessments_risk_level", table_name="risk_assessments")
    op.drop_index("ix_risk_assessments_access_request_id", table_name="risk_assessments")
    op.drop_index("ix_risk_assessments_device_id", table_name="risk_assessments")
    op.drop_index("ix_risk_assessments_user_id", table_name="risk_assessments")
    op.drop_table("risk_assessments")

    op.drop_index("ix_device_verification_history_created_at", table_name="device_verification_history")
    op.drop_index("ix_device_verification_history_device_id", table_name="device_verification_history")
    op.drop_table("device_verification_history")

    op.drop_index("ix_devices_last_seen_at", table_name="devices")
    op.drop_index("ix_devices_trust_status", table_name="devices")
    op.drop_index("ix_devices_os_family", table_name="devices")
    op.drop_index("ix_devices_client_device_uuid", table_name="devices")
    op.drop_index("ix_devices_user_id", table_name="devices")
    op.drop_table("devices")
