"""Canonical shared enums aligned with docs/architecture/INTEGRATION_CONTRACT.md."""

from enum import StrEnum


class UserStatus(StrEnum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    SUSPENDED = "SUSPENDED"


class DeviceTrustStatus(StrEnum):
    TRUSTED = "TRUSTED"
    PENDING = "PENDING"
    UNTRUSTED = "UNTRUSTED"
    REVOKED = "REVOKED"


class RiskLevel(StrEnum):
    LOW = "LOW"  # 0-29
    MEDIUM = "MEDIUM"  # 30-69
    HIGH = "HIGH"  # 70-89
    CRITICAL = "CRITICAL"  # 90-100


class AccessDecision(StrEnum):
    ALLOW = "ALLOW"
    STEP_UP_MFA = "STEP_UP_MFA"
    DENY = "DENY"


class ResourceSensitivity(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class AlertSource(StrEnum):
    RISK = "RISK"
    UBA = "UBA"
    PDP = "PDP"
    AUTH = "AUTH"


class AlertStatus(StrEnum):
    OPEN = "OPEN"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    RESOLVED = "RESOLVED"
