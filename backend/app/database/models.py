"""Central model registry imported by Alembic `env.py`."""

from app.database.base import Base
from app.models.analytics import Anomaly, LoginHistory, UserActivity
from app.models.auth import UserSession
from app.models.device import Device, DeviceVerificationHistory
from app.models.iam import Permission, Role, RolePermission, UserRole
from app.models.mfa import MFAMethod, RecoveryCode
from app.models.monitoring import AuditLog, SecurityAlert, SecurityEvent
from app.models.policy import AccessPolicy, AccessRequest, Resource
from app.models.risk import RiskAssessment
from app.models.user import User

__all__ = [
    "Base",
    "User",
    "UserSession",
    "MFAMethod",
    "RecoveryCode",
    "Role",
    "Permission",
    "UserRole",
    "RolePermission",
    "Resource",
    "AccessPolicy",
    "AccessRequest",
    "Device",
    "DeviceVerificationHistory",
    "RiskAssessment",
    "SecurityEvent",
    "SecurityAlert",
    "AuditLog",
    "UserActivity",
    "LoginHistory",
    "Anomaly",
]
