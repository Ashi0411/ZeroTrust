"""Add User Behaviour Analytics (UBA) tables and append-only Audit Logs table.

Revision ID: 0003_uba_and_audit_logs
Revises: 0002_device_risk_alerts
Create Date: 2026-12-25 03:50:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0003_uba_and_audit_logs"
down_revision: str | None = "0002_device_risk_alerts"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PortableJSON = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "user_activities",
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
        sa.Column("action", sa.String(length=120), nullable=False),
        sa.Column("resource_code", sa.String(length=120), nullable=True),
        sa.Column("outcome", sa.String(length=40), nullable=False),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("metadata", PortableJSON, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_user_activities_user_id", "user_activities", ["user_id"], unique=False)
    op.create_index("ix_user_activities_device_id", "user_activities", ["device_id"], unique=False)
    op.create_index("ix_user_activities_action", "user_activities", ["action"], unique=False)
    op.create_index("ix_user_activities_resource_code", "user_activities", ["resource_code"], unique=False)
    op.create_index("ix_user_activities_outcome", "user_activities", ["outcome"], unique=False)
    op.create_index("ix_user_activities_created_at", "user_activities", ["created_at"], unique=False)

    op.create_table(
        "login_history",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("email_attempted", sa.String(length=255), nullable=False),
        sa.Column(
            "device_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("devices.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("success", sa.Boolean(), nullable=False),
        sa.Column("failure_reason", sa.String(length=255), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("user_agent", sa.String(length=512), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_login_history_user_id", "login_history", ["user_id"], unique=False)
    op.create_index("ix_login_history_email_attempted", "login_history", ["email_attempted"], unique=False)
    op.create_index("ix_login_history_device_id", "login_history", ["device_id"], unique=False)
    op.create_index("ix_login_history_success", "login_history", ["success"], unique=False)
    op.create_index("ix_login_history_ip_address", "login_history", ["ip_address"], unique=False)
    op.create_index("ix_login_history_created_at", "login_history", ["created_at"], unique=False)

    op.create_table(
        "anomalies",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("anomaly_type", sa.String(length=80), nullable=False),
        sa.Column("severity", sa.String(length=20), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("signal_data", PortableJSON, nullable=False),
        sa.Column("detected_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_anomalies_user_id", "anomalies", ["user_id"], unique=False)
    op.create_index("ix_anomalies_anomaly_type", "anomalies", ["anomaly_type"], unique=False)
    op.create_index("ix_anomalies_severity", "anomalies", ["severity"], unique=False)
    op.create_index("ix_anomalies_detected_at", "anomalies", ["detected_at"], unique=False)
    op.create_index("ix_anomalies_resolved_at", "anomalies", ["resolved_at"], unique=False)

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "actor_user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("action", sa.String(length=120), nullable=False),
        sa.Column("target_type", sa.String(length=80), nullable=False),
        sa.Column("target_id", sa.String(length=120), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("metadata", PortableJSON, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_audit_logs_actor_user_id", "audit_logs", ["actor_user_id"], unique=False)
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"], unique=False)
    op.create_index("ix_audit_logs_target_type", "audit_logs", ["target_type"], unique=False)
    op.create_index("ix_audit_logs_target_id", "audit_logs", ["target_id"], unique=False)
    op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_audit_logs_created_at", table_name="audit_logs")
    op.drop_index("ix_audit_logs_target_id", table_name="audit_logs")
    op.drop_index("ix_audit_logs_target_type", table_name="audit_logs")
    op.drop_index("ix_audit_logs_action", table_name="audit_logs")
    op.drop_index("ix_audit_logs_actor_user_id", table_name="audit_logs")
    op.drop_table("audit_logs")

    op.drop_index("ix_anomalies_resolved_at", table_name="anomalies")
    op.drop_index("ix_anomalies_detected_at", table_name="anomalies")
    op.drop_index("ix_anomalies_severity", table_name="anomalies")
    op.drop_index("ix_anomalies_anomaly_type", table_name="anomalies")
    op.drop_index("ix_anomalies_user_id", table_name="anomalies")
    op.drop_table("anomalies")

    op.drop_index("ix_login_history_created_at", table_name="login_history")
    op.drop_index("ix_login_history_ip_address", table_name="login_history")
    op.drop_index("ix_login_history_success", table_name="login_history")
    op.drop_index("ix_login_history_device_id", table_name="login_history")
    op.drop_index("ix_login_history_email_attempted", table_name="login_history")
    op.drop_index("ix_login_history_user_id", table_name="login_history")
    op.drop_table("login_history")

    op.drop_index("ix_user_activities_created_at", table_name="user_activities")
    op.drop_index("ix_user_activities_outcome", table_name="user_activities")
    op.drop_index("ix_user_activities_resource_code", table_name="user_activities")
    op.drop_index("ix_user_activities_action", table_name="user_activities")
    op.drop_index("ix_user_activities_device_id", table_name="user_activities")
    op.drop_index("ix_user_activities_user_id", table_name="user_activities")
    op.drop_table("user_activities")
