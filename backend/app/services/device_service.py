"""Device Trust Management service implementing `DeviceTrustServiceProtocol`.

Honest Web-Only Scope:
- Observed browser/HTTP metadata: `client_device_uuid` (`X-Device-Id`), `ip_address`,
  `os_family`, `os_version`, `browser`, and `last_seen_at`.
- Simulated endpoint posture: native OS checks (disk encryption, OS patch status,
  EDR/antivirus, TPM attestation, host firewall) cannot be inspected from a web browser
  and are explicitly stored with `is_simulated: true` and a disclaimer.
"""

import logging
import math
from typing import Any
from uuid import UUID

from fastapi import status
from sqlalchemy import asc, desc, func, or_, select, update
from sqlalchemy.orm import Session

from app.core.enums import DeviceTrustStatus
from app.core.exceptions import AppException
from app.database.base import utc_now
from app.models.auth import UserSession
from app.models.device import Device, DeviceVerificationHistory
from app.models.monitoring import SecurityEvent
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.device import (
    DeviceDetailResponse,
    DeviceHeartbeatRequest,
    DeviceOwnerSummary,
    DeviceRegisterRequest,
    DeviceResponse,
    DeviceSortField,
    DeviceVerificationHistoryItem,
)
from app.schemas.user import SortOrder
from app.services.integrations import (
    DeviceTrustResult,
    SecurityMonitoringServiceProtocol,
)

logger = logging.getLogger("zerotrust.devices")

SIMULATED_POSTURE_DISCLAIMER = (
    "Web-only limitation: endpoint security checks (disk encryption, OS patches, EDR/antivirus, "
    "TPM, firewall) are simulated server-side placeholders and do not inspect native OS software."
)

_SORT_COLUMNS = {
    DeviceSortField.LAST_SEEN_AT: Device.last_seen_at,
    DeviceSortField.CREATED_AT: Device.created_at,
    DeviceSortField.TRUST_SCORE: Device.trust_score,
    DeviceSortField.NAME: Device.name,
}


def _check(check_id: str, label: str, check_status: str, detail: str) -> dict[str, str]:
    return {"id": check_id, "label": label, "status": check_status, "detail": detail}


def build_simulated_posture(
    trust_status: DeviceTrustStatus, *, summary: str | None = None
) -> dict[str, Any]:
    """Build an explicitly flagged simulated posture snapshot matching device trust state."""
    evaluated_at = utc_now().isoformat()

    if trust_status == DeviceTrustStatus.TRUSTED:
        default_summary = "Approved device with compliant simulated baseline controls."
        checks = [
            _check("disk_encryption", "Full-Disk Encryption", "Pass", "Simulated compliant"),
            _check("os_patch", "OS Patch Compliance", "Pass", "Simulated compliant"),
            _check("edr_agent", "Endpoint Protection (EDR)", "Pass", "Simulated compliant"),
            _check("hardware_tpm", "Secure Boot & TPM", "Pass", "Simulated compliant"),
            _check("firewall", "Host Firewall", "Pass", "Simulated compliant"),
        ]
    elif trust_status == DeviceTrustStatus.PENDING:
        default_summary = "Newly registered browser endpoint awaiting administrator trust verification."
        checks = [
            _check("disk_encryption", "Full-Disk Encryption", "Warning", "Unverified (simulated)"),
            _check("os_patch", "OS Patch Compliance", "Pass", "Browser UA observed"),
            _check("edr_agent", "Endpoint Protection (EDR)", "Warning", "Not attested (simulated)"),
            _check("hardware_tpm", "Secure Boot & TPM", "Warning", "Not attested (simulated)"),
            _check("firewall", "Host Firewall", "Pass", "Simulated baseline"),
        ]
    elif trust_status == DeviceTrustStatus.UNTRUSTED:
        default_summary = "Endpoint marked untrusted; simulated posture reports compliance drift."
        checks = [
            _check("disk_encryption", "Full-Disk Encryption", "Warning", "Unverified (simulated)"),
            _check("os_patch", "OS Patch Compliance", "Fail", "Simulated posture drift"),
            _check("edr_agent", "Endpoint Protection (EDR)", "Fail", "Simulated agent missing"),
            _check("hardware_tpm", "Secure Boot & TPM", "Warning", "Unverified (simulated)"),
            _check("firewall", "Host Firewall", "Warning", "Unverified (simulated)"),
        ]
    else:  # REVOKED
        default_summary = "Endpoint trust revoked by administrator; blocked from Zero Trust access."
        checks = [
            _check("disk_encryption", "Full-Disk Encryption", "Fail", "Device revoked (simulated)"),
            _check("os_patch", "OS Patch Compliance", "Fail", "Device revoked (simulated)"),
            _check("edr_agent", "Endpoint Protection (EDR)", "Fail", "Device revoked (simulated)"),
            _check("hardware_tpm", "Secure Boot & TPM", "Fail", "Device revoked (simulated)"),
            _check("firewall", "Host Firewall", "Fail", "Device revoked (simulated)"),
        ]

    return {
        "is_simulated": True,
        "disclaimer": SIMULATED_POSTURE_DISCLAIMER,
        "evaluated_at": evaluated_at,
        "summary": summary or default_summary,
        "checks": checks,
    }


def parse_user_agent_hints(user_agent: str | None) -> tuple[str, str]:
    """Derive best-effort OS family and browser hints from HTTP User-Agent header."""
    if not user_agent:
        return "Unknown", "Unknown"
    ua = user_agent.lower()

    if "windows" in ua:
        os_family = "Windows"
    elif "mac os" in ua or "macintosh" in ua:
        os_family = "macOS"
    elif "android" in ua:
        os_family = "Android"
    elif "iphone" in ua or "ipad" in ua or "ios" in ua:
        os_family = "iOS"
    elif "linux" in ua:
        os_family = "Linux"
    else:
        os_family = "Unknown"

    if "edg/" in ua:
        browser = "Edge"
    elif "chrome/" in ua and "edg/" not in ua:
        browser = "Chrome"
    elif "firefox/" in ua:
        browser = "Firefox"
    elif "safari/" in ua and "chrome/" not in ua:
        browser = "Safari"
    else:
        browser = user_agent[:80]

    return os_family, browser


class DeviceTrustService:
    """Backend-authoritative Device Trust Management and PDP lookup service."""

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
        target_id: UUID,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        logger.info(
            action,
            extra={
                "extra_fields": {
                    "actor_user_id": str(actor_id) if actor_id else None,
                    "target_type": "device",
                    "target_id": str(target_id),
                    **(metadata or {}),
                }
            },
        )
        if self._monitoring is not None:
            self._monitoring.record_audit_log(
                db,
                actor_id=actor_id,
                action=action,
                target_type="device",
                target_id=str(target_id),
                metadata=metadata,
            )

    @staticmethod
    def _load_owners(db: Session, user_ids: list[UUID]) -> dict[UUID, DeviceOwnerSummary]:
        if not user_ids:
            return {}
        users = list(db.scalars(select(User).where(User.id.in_(set(user_ids)))).all())
        return {
            u.id: DeviceOwnerSummary(
                id=u.id,
                email=u.email,
                full_name=u.full_name,
                department=u.department,
            )
            for u in users
        }

    @staticmethod
    def _to_device_response(
        device: Device,
        owner: DeviceOwnerSummary | None = None,
    ) -> DeviceResponse:
        posture = dict(device.posture_snapshot or {})
        posture.setdefault("is_simulated", True)
        return DeviceResponse(
            id=device.id,
            user_id=device.user_id,
            client_device_uuid=device.client_device_uuid,
            name=device.name,
            device_type=device.device_type,
            os_family=device.os_family,
            os_version=device.os_version,
            browser=device.browser,
            ip_address=device.ip_address,
            network_zone=device.network_zone,
            trust_status=device.trust_status,
            trust_score=device.trust_score,
            posture_snapshot=posture,
            is_simulated_posture=bool(posture.get("is_simulated", True)),
            last_seen_at=device.last_seen_at,
            created_at=device.created_at,
            owner=owner,
        )

    @staticmethod
    def _get_device_or_404(db: Session, device_id: UUID) -> Device:
        device = db.get(Device, device_id)
        if device is None:
            raise AppException(
                code="DEVICE_NOT_FOUND",
                message="Device not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return device

    # ------------------------------------------------------------------
    # Typed in-process PDP contract (`DeviceTrustServiceProtocol`)
    # ------------------------------------------------------------------

    def get_device_trust(
        self,
        db: Session,
        user_id: UUID,
        client_device_uuid: str | None,
        *,
        ip_address: str | None = None,
        user_agent: str | None = None,
        auto_record_unknown: bool = True,
    ) -> DeviceTrustResult:
        """Authoritative trust lookup for Minal's Central PDP.

        - Missing `client_device_uuid` -> returns UNTRUSTED (score 0).
        - Unrecognized `(user_id, client_device_uuid)` -> creates a PENDING device
          (never auto-TRUSTED) when `auto_record_unknown=True` and returns PENDING.
        - Known device -> refreshes `last_seen_at` and returns stored trust posture.
        """
        cleaned_uuid = (client_device_uuid or "").strip()
        if not cleaned_uuid:
            return DeviceTrustResult(
                device_id=None,
                trust_status=DeviceTrustStatus.UNTRUSTED,
                trust_score=0,
                is_simulated_posture=True,
                last_seen_at=None,
            )

        device = db.scalar(
            select(Device).where(
                Device.user_id == user_id,
                Device.client_device_uuid == cleaned_uuid,
            )
        )

        if device is None:
            if not auto_record_unknown:
                return DeviceTrustResult(
                    device_id=None,
                    trust_status=DeviceTrustStatus.UNTRUSTED,
                    trust_score=0,
                    is_simulated_posture=True,
                    last_seen_at=None,
                )

            os_family, browser = parse_user_agent_hints(user_agent)
            now = utc_now()
            device = Device(
                user_id=user_id,
                client_device_uuid=cleaned_uuid,
                name=f"Unregistered {os_family} ({cleaned_uuid[:8]})",
                device_type="Browser",
                os_family=os_family,
                browser=browser,
                ip_address=ip_address,
                trust_status=DeviceTrustStatus.PENDING,
                trust_score=45,
                posture_snapshot=build_simulated_posture(DeviceTrustStatus.PENDING),
                last_seen_at=now,
            )
            db.add(device)
            db.flush()
            db.add(
                DeviceVerificationHistory(
                    device_id=device.id,
                    previous_status=None,
                    new_status=DeviceTrustStatus.PENDING,
                    changed_by=None,
                    reason="Unrecognized device observed during verification; marked PENDING.",
                )
            )
            db.commit()
            db.refresh(device)
        else:
            if auto_record_unknown:
                device.last_seen_at = utc_now()
                if ip_address:
                    device.ip_address = ip_address
                db.commit()
                db.refresh(device)

        posture = device.posture_snapshot or {}
        return DeviceTrustResult(
            device_id=device.id,
            trust_status=device.trust_status,
            trust_score=device.trust_score,
            is_simulated_posture=bool(posture.get("is_simulated", True)),
            last_seen_at=device.last_seen_at,
        )

    # ------------------------------------------------------------------
    # REST API operations
    # ------------------------------------------------------------------

    def register_device(
        self,
        db: Session,
        *,
        user_id: UUID,
        payload: DeviceRegisterRequest,
        header_device_uuid: str | None,
        ip_address: str | None,
        user_agent: str | None,
    ) -> DeviceResponse:
        device_uuid = (payload.client_device_uuid or header_device_uuid or "").strip()
        if len(device_uuid) < 8 or len(device_uuid) > 64:
            raise AppException(
                code="DEVICE_ID_REQUIRED",
                message="A valid client_device_uuid (8-64 chars) or X-Device-Id header is required.",
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            )

        ua_os, ua_browser = parse_user_agent_hints(user_agent)
        os_family = payload.os_family if payload.os_family != "Unknown" else ua_os
        browser = payload.browser or ua_browser

        existing = db.scalar(
            select(Device).where(
                Device.user_id == user_id,
                Device.client_device_uuid == device_uuid,
            )
        )

        if existing is not None:
            if existing.trust_status == DeviceTrustStatus.REVOKED:
                raise AppException(
                    code="DEVICE_REVOKED",
                    message=(
                        "This device has been revoked and cannot be re-registered without "
                        "administrator approval."
                    ),
                    status_code=status.HTTP_403_FORBIDDEN,
                )
            existing.name = payload.name
            existing.device_type = payload.device_type
            existing.os_family = os_family
            existing.os_version = payload.os_version
            existing.browser = browser
            existing.network_zone = payload.network_zone
            if ip_address:
                existing.ip_address = ip_address
            existing.last_seen_at = utc_now()
            db.commit()
            db.refresh(existing)
            owner = self._load_owners(db, [existing.user_id]).get(existing.user_id)
            return self._to_device_response(existing, owner)

        now = utc_now()
        device = Device(
            user_id=user_id,
            client_device_uuid=device_uuid,
            name=payload.name,
            device_type=payload.device_type,
            os_family=os_family,
            os_version=payload.os_version,
            browser=browser,
            ip_address=ip_address,
            network_zone=payload.network_zone,
            trust_status=DeviceTrustStatus.PENDING,
            trust_score=45,
            posture_snapshot=build_simulated_posture(DeviceTrustStatus.PENDING),
            last_seen_at=now,
        )
        db.add(device)
        db.flush()
        db.add(
            DeviceVerificationHistory(
                device_id=device.id,
                previous_status=None,
                new_status=DeviceTrustStatus.PENDING,
                changed_by=user_id,
                reason="Registered by user; pending administrator approval.",
            )
        )
        db.commit()
        db.refresh(device)

        self._emit_audit(
            db,
            actor_id=user_id,
            action="device_registered",
            target_id=device.id,
            metadata={"trust_status": device.trust_status.value, "os_family": device.os_family},
        )
        owner = self._load_owners(db, [device.user_id]).get(device.user_id)
        return self._to_device_response(device, owner)

    def list_devices(
        self,
        db: Session,
        *,
        owner_user_id: UUID | None = None,
        search: str | None = None,
        trust_status: DeviceTrustStatus | None = None,
        os_family: str | None = None,
        sort_by: DeviceSortField = DeviceSortField.LAST_SEEN_AT,
        sort_order: SortOrder = SortOrder.DESC,
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedResponse[DeviceResponse]:
        stmt = select(Device)

        if owner_user_id is not None:
            stmt = stmt.where(Device.user_id == owner_user_id)

        if trust_status is not None:
            stmt = stmt.where(Device.trust_status == trust_status)

        if os_family and os_family.strip():
            stmt = stmt.where(func.lower(Device.os_family) == os_family.strip().lower())

        if search and search.strip():
            pattern = f"%{search.strip()}%"
            user_match_subq = select(User.id).where(
                or_(User.email.ilike(pattern), User.full_name.ilike(pattern))
            )
            stmt = stmt.where(
                or_(
                    Device.name.ilike(pattern),
                    Device.client_device_uuid.ilike(pattern),
                    Device.ip_address.ilike(pattern),
                    Device.user_id.in_(user_match_subq),
                )
            )

        total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        total_pages = math.ceil(total / page_size) if total > 0 else 0

        sort_col = _SORT_COLUMNS[sort_by]
        order_expr = asc(sort_col) if sort_order == SortOrder.ASC else desc(sort_col)
        offset = (page - 1) * page_size

        devices = list(
            db.scalars(stmt.order_by(order_expr, asc(Device.id)).offset(offset).limit(page_size)).all()
        )
        owners = self._load_owners(db, [d.user_id for d in devices])
        items = [self._to_device_response(d, owners.get(d.user_id)) for d in devices]

        return PaginatedResponse[DeviceResponse](
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    def get_device_detail(self, db: Session, device_id: UUID) -> DeviceDetailResponse:
        device = self._get_device_or_404(db, device_id)
        owner = self._load_owners(db, [device.user_id]).get(device.user_id)
        history_rows = list(
            db.scalars(
                select(DeviceVerificationHistory)
                .where(DeviceVerificationHistory.device_id == device.id)
                .order_by(desc(DeviceVerificationHistory.created_at))
                .limit(25)
            ).all()
        )
        base = self._to_device_response(device, owner)
        return DeviceDetailResponse(
            **base.model_dump(),
            verification_history=[
                DeviceVerificationHistoryItem.model_validate(row) for row in history_rows
            ],
        )

    def _transition_trust_status(
        self,
        db: Session,
        *,
        device_id: UUID,
        new_status: DeviceTrustStatus,
        new_score: int,
        actor_id: UUID,
        reason: str | None,
        action_name: str,
        revoke_sessions: bool = False,
    ) -> DeviceDetailResponse:
        device = self._get_device_or_404(db, device_id)
        previous_status = device.trust_status
        device.trust_status = new_status
        device.trust_score = new_score
        device.posture_snapshot = build_simulated_posture(
            new_status,
            summary=reason or None,
        )

        db.add(
            DeviceVerificationHistory(
                device_id=device.id,
                previous_status=previous_status,
                new_status=new_status,
                changed_by=actor_id,
                reason=reason,
            )
        )

        if revoke_sessions:
            db.execute(
                update(UserSession)
                .where(UserSession.device_id == device.id, UserSession.revoked_at.is_(None))
                .values(revoked_at=utc_now())
            )
            db.add(
                SecurityEvent(
                    event_type="DEVICE_REVOKED",
                    severity="HIGH",
                    user_id=device.user_id,
                    device_id=device.id,
                    summary=f"Device '{device.name}' trust revoked by administrator.",
                    details={
                        "previous_status": previous_status.value,
                        "new_status": new_status.value,
                        "changed_by": str(actor_id),
                        "reason": reason,
                    },
                )
            )

        db.commit()
        db.refresh(device)

        self._emit_audit(
            db,
            actor_id=actor_id,
            action=action_name,
            target_id=device.id,
            metadata={
                "previous_status": previous_status.value,
                "new_status": new_status.value,
                "trust_score": new_score,
            },
        )
        return self.get_device_detail(db, device.id)

    def approve_device(
        self, db: Session, device_id: UUID, *, actor_id: UUID, reason: str | None = None
    ) -> DeviceDetailResponse:
        return self._transition_trust_status(
            db,
            device_id=device_id,
            new_status=DeviceTrustStatus.TRUSTED,
            new_score=90,
            actor_id=actor_id,
            reason=reason or "Approved by security administrator.",
            action_name="device_approved",
        )

    def untrust_device(
        self, db: Session, device_id: UUID, *, actor_id: UUID, reason: str | None = None
    ) -> DeviceDetailResponse:
        return self._transition_trust_status(
            db,
            device_id=device_id,
            new_status=DeviceTrustStatus.UNTRUSTED,
            new_score=35,
            actor_id=actor_id,
            reason=reason or "Marked untrusted pending posture verification.",
            action_name="device_marked_untrusted",
        )

    def revoke_device(
        self, db: Session, device_id: UUID, *, actor_id: UUID, reason: str | None = None
    ) -> DeviceDetailResponse:
        return self._transition_trust_status(
            db,
            device_id=device_id,
            new_status=DeviceTrustStatus.REVOKED,
            new_score=0,
            actor_id=actor_id,
            reason=reason or "Device trust revoked and active sessions invalidated.",
            action_name="device_revoked",
            revoke_sessions=True,
        )

    def record_heartbeat(
        self,
        db: Session,
        *,
        device_id: UUID,
        actor_id: UUID,
        is_privileged: bool,
        payload: DeviceHeartbeatRequest,
        ip_address: str | None,
    ) -> DeviceResponse:
        device = self._get_device_or_404(db, device_id)
        if not is_privileged and device.user_id != actor_id:
            raise AppException(
                code="FORBIDDEN",
                message="You do not have permission to update this device.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        if device.trust_status == DeviceTrustStatus.REVOKED:
            raise AppException(
                code="DEVICE_REVOKED",
                message="Revoked devices cannot submit heartbeats.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        if payload.os_family is not None:
            device.os_family = payload.os_family
        if payload.os_version is not None:
            device.os_version = payload.os_version
        if payload.browser is not None:
            device.browser = payload.browser
        if payload.network_zone is not None:
            device.network_zone = payload.network_zone
        if ip_address:
            device.ip_address = ip_address
        device.last_seen_at = utc_now()

        db.commit()
        db.refresh(device)
        owner = self._load_owners(db, [device.user_id]).get(device.user_id)
        return self._to_device_response(device, owner)


device_service = DeviceTrustService()
