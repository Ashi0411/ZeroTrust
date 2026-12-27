"""Central Zero Trust Policy Engine (PDP/PEP), Protected Resources, and Dynamic Policies."""

import logging
from math import ceil
from typing import Any
from uuid import UUID

from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.enums import (
    AccessDecision,
    AlertSource,
    DeviceTrustStatus,
    ResourceSensitivity,
    RiskLevel,
)
from app.core.exceptions import AppException
from app.core.security import decode_token
from app.database.base import utc_now
from app.models.device import Device
from app.models.policy import AccessPolicy, AccessRequest, Resource
from app.models.user import User
from app.schemas.policy import (
    AccessDecisionResponse,
    AccessRequestHistoryItem,
    PolicyCreateRequest,
    PolicyOut,
    PolicyUpdateRequest,
    ResourceOut,
)
from app.services.integrations import (
    DeviceTrustResult,
    DeviceTrustServiceProtocol,
    RiskAssessmentServiceProtocol,
    RiskResult,
    SecurityMonitoringServiceProtocol,
)

logger = logging.getLogger("zerotrust.pdp")

DEVICE_TRUST_RANK: dict[DeviceTrustStatus, int] = {
    DeviceTrustStatus.REVOKED: 0,
    DeviceTrustStatus.UNTRUSTED: 1,
    DeviceTrustStatus.PENDING: 2,
    DeviceTrustStatus.TRUSTED: 3,
}

# Simulated ABC Technologies enterprise portals
BASELINE_RESOURCES: list[dict[str, Any]] = [
    {
        "code": "hr-portal",
        "name": "HR Management Portal",
        "department": "HR",
        "sensitivity": ResourceSensitivity.HIGH,
        "required_permission": "resource:hr:access",
        "min_device_trust": DeviceTrustStatus.TRUSTED,
    },
    {
        "code": "finance-portal",
        "name": "Finance Management Portal",
        "department": "Finance",
        "sensitivity": ResourceSensitivity.CRITICAL,
        "required_permission": "resource:finance:access",
        "min_device_trust": DeviceTrustStatus.TRUSTED,
    },
    {
        "code": "it-admin-portal",
        "name": "IT Administration Portal",
        "department": "IT",
        "sensitivity": ResourceSensitivity.CRITICAL,
        "required_permission": "resource:it_admin:access",
        "min_device_trust": DeviceTrustStatus.TRUSTED,
    },
    {
        "code": "internal-documents",
        "name": "Internal Confidential Documents",
        "department": "Operations",
        "sensitivity": ResourceSensitivity.MEDIUM,
        "required_permission": "resource:documents:access",
        "min_device_trust": DeviceTrustStatus.TRUSTED,
    },
    {
        "code": "project-portal",
        "name": "Project Management Portal",
        "department": "Operations",
        "sensitivity": ResourceSensitivity.LOW,
        "required_permission": "resource:projects:access",
        "min_device_trust": DeviceTrustStatus.PENDING,
    },
]

SIMULATED_PORTAL_CONTENT: dict[str, dict[str, Any]] = {
    "hr-portal": {
        "organization": "ABC Technologies",
        "portal": "HR Management Portal",
        "modules": ["Employee Directory", "Payroll Reviews", "Leave Approvals"],
    },
    "finance-portal": {
        "organization": "ABC Technologies",
        "portal": "Finance Management Portal",
        "modules": ["General Ledger", "Quarterly Treasury", "Vendor Payouts"],
    },
    "it-admin-portal": {
        "organization": "ABC Technologies",
        "portal": "IT Administration Portal",
        "modules": ["Infrastructure Inventory", "SSO & Certificates", "Incident Console"],
    },
    "internal-documents": {
        "organization": "ABC Technologies",
        "portal": "Internal Confidential Documents",
        "modules": ["Architecture Specs", "Compliance Policies", "Board Briefings"],
    },
    "project-portal": {
        "organization": "ABC Technologies",
        "portal": "Project Management Portal",
        "modules": ["Active Sprints", "Milestones", "Team Roadmaps"],
    },
}


def _hour_within_window(current_hour: int, start_hour: int | None, end_hour: int | None) -> bool:
    if start_hour is None or end_hour is None:
        return True
    if start_hour <= end_hour:
        return start_hour <= current_hour <= end_hour
    # Overnight window (e.g. 22 -> 6)
    return current_hour >= start_hour or current_hour <= end_hour


class PolicyEngineService:
    """Protected resources, dynamic access policies, and Central Zero Trust PDP."""

    @staticmethod
    def seed_baseline_resources(db: Session) -> list[Resource]:
        """Idempotently seed the 5 ABC Technologies protected resources."""
        existing_by_code = {r.code: r for r in db.scalars(select(Resource)).all()}
        for spec in BASELINE_RESOURCES:
            if spec["code"] not in existing_by_code:
                res = Resource(**spec, is_active=True)
                db.add(res)
                db.flush()
                existing_by_code[res.code] = res
        db.commit()
        return list(existing_by_code.values())

    @staticmethod
    def list_resources(db: Session) -> list[ResourceOut]:
        resources = db.scalars(
            select(Resource).where(Resource.is_active.is_(True)).order_by(Resource.name.asc())
        ).all()
        return [ResourceOut.model_validate(r) for r in resources]

    @staticmethod
    def get_resource(db: Session, resource_id: UUID) -> Resource:
        resource = db.get(Resource, resource_id)
        if resource is None:
            raise AppException(
                code="RESOURCE_NOT_FOUND",
                message="Protected resource not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return resource

    @staticmethod
    def get_portal_payload(resource: Resource) -> dict[str, Any]:
        return SIMULATED_PORTAL_CONTENT.get(
            resource.code,
            {"organization": "ABC Technologies", "portal": resource.name, "modules": []},
        )

    # --- Dynamic Access Policies CRUD ---

    @staticmethod
    def list_policies(db: Session) -> list[PolicyOut]:
        policies = db.scalars(
            select(AccessPolicy).order_by(AccessPolicy.priority.asc(), AccessPolicy.name.asc())
        ).all()
        return [PolicyOut.model_validate(p) for p in policies]

    @staticmethod
    def create_policy(
        db: Session,
        payload: PolicyCreateRequest,
        *,
        actor_id: UUID,
        monitoring_service: SecurityMonitoringServiceProtocol,
    ) -> PolicyOut:
        if payload.resource_id is not None and db.get(Resource, payload.resource_id) is None:
            raise AppException(
                code="RESOURCE_NOT_FOUND",
                message="Target resource does not exist.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        policy = AccessPolicy(
            name=payload.name.strip(),
            resource_id=payload.resource_id,
            allowed_roles=payload.allowed_roles,
            required_permission=payload.required_permission,
            min_device_trust=payload.min_device_trust,
            max_risk_score=payload.max_risk_score,
            allowed_hours_start=payload.allowed_hours_start,
            allowed_hours_end=payload.allowed_hours_end,
            priority=payload.priority,
            is_enabled=payload.is_enabled,
        )
        db.add(policy)
        db.commit()
        db.refresh(policy)

        monitoring_service.record_audit_log(
            db,
            actor_id=actor_id,
            action="POLICY_CREATED",
            target_type="access_policy",
            target_id=str(policy.id),
            metadata={"name": policy.name, "max_risk_score": policy.max_risk_score},
            alert_source=AlertSource.PDP,
        )
        return PolicyOut.model_validate(policy)

    @staticmethod
    def update_policy(
        db: Session,
        policy_id: UUID,
        payload: PolicyUpdateRequest,
        *,
        actor_id: UUID,
        monitoring_service: SecurityMonitoringServiceProtocol,
    ) -> PolicyOut:
        policy = db.get(AccessPolicy, policy_id)
        if policy is None:
            raise AppException(
                code="POLICY_NOT_FOUND",
                message="Access policy not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        updates = payload.model_dump(exclude_unset=True)
        if "resource_id" in updates and updates["resource_id"] is not None:
            if db.get(Resource, updates["resource_id"]) is None:
                raise AppException(
                    code="RESOURCE_NOT_FOUND",
                    message="Target resource does not exist.",
                    status_code=status.HTTP_404_NOT_FOUND,
                )

        for field_name, value in updates.items():
            setattr(policy, field_name, value.strip() if isinstance(value, str) else value)

        db.commit()
        db.refresh(policy)

        monitoring_service.record_audit_log(
            db,
            actor_id=actor_id,
            action="POLICY_UPDATED",
            target_type="access_policy",
            target_id=str(policy.id),
            metadata={"updated_fields": sorted(updates.keys())},
            alert_source=AlertSource.PDP,
        )
        return PolicyOut.model_validate(policy)

    @staticmethod
    def delete_policy(
        db: Session,
        policy_id: UUID,
        *,
        actor_id: UUID,
        monitoring_service: SecurityMonitoringServiceProtocol,
    ) -> None:
        policy = db.get(AccessPolicy, policy_id)
        if policy is None:
            raise AppException(
                code="POLICY_NOT_FOUND",
                message="Access policy not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        policy_name = policy.name
        db.delete(policy)
        db.commit()

        monitoring_service.record_audit_log(
            db,
            actor_id=actor_id,
            action="POLICY_DELETED",
            target_type="access_policy",
            target_id=str(policy_id),
            metadata={"name": policy_name},
            alert_source=AlertSource.PDP,
        )

    # --- Central Policy Decision Point (PDP) ---

    @staticmethod
    def _verify_step_up_token(
        db: Session,
        *,
        raw_token: str | None,
        user_id: UUID,
        session_id: UUID,
        resource_id: UUID,
    ) -> bool:
        if not raw_token:
            return False
        try:
            claims = decode_token(raw_token, expected_type="step_up_mfa")
        except AppException:
            return False

        if claims.get("sub") != str(user_id) or claims.get("session_id") != str(session_id):
            return False

        req_id = claims.get("access_request_id")
        if req_id:
            try:
                prev = db.get(AccessRequest, UUID(req_id))
            except ValueError:
                return False
            if prev is None or prev.user_id != user_id or prev.resource_id != resource_id:
                return False
        return True

    @classmethod
    def evaluate_access(
        cls,
        db: Session,
        *,
        user_id: UUID,
        session_id: UUID,
        user_roles: list[str],
        user_permissions: list[str],
        resource_id: UUID,
        client_device_uuid: str | None,
        step_up_token: str | None,
        request_meta: dict[str, Any],
        device_trust_service: DeviceTrustServiceProtocol,
        risk_assessment_service: RiskAssessmentServiceProtocol,
        monitoring_service: SecurityMonitoringServiceProtocol,
    ) -> AccessDecisionResponse:
        resource = cls.get_resource(db, resource_id)
        now = utc_now()
        is_admin = "Admin" in user_roles
        step_up_verified = cls._verify_step_up_token(
            db,
            raw_token=step_up_token,
            user_id=user_id,
            session_id=session_id,
            resource_id=resource.id,
        )

        reasons: list[str] = []
        evaluated_policy_ids: list[str] = []
        decision: AccessDecision | None = None
        device_result: DeviceTrustResult | None = None
        risk_result: RiskResult | None = None

        # 1. Hard Override: resource must be active
        if not resource.is_active:
            decision = AccessDecision.DENY
            reasons.append("Target resource is currently inactive.")

        # 2. Hard Override: IAM permission check (never bypassed by low risk or MFA)
        if decision is None and not is_admin and resource.required_permission not in user_permissions:
            decision = AccessDecision.DENY
            reasons.append("Missing required IAM permission for this resource.")

        # 3. Device Trust Lookup (Fail-Closed on unavailable or malformed response)
        if decision is None:
            try:
                device_result = device_trust_service.get_device_trust(db, user_id, client_device_uuid)
                if not isinstance(device_result, DeviceTrustResult) or not isinstance(
                    device_result.trust_status, DeviceTrustStatus
                ):
                    raise ValueError("Malformed device trust result")
            except Exception:
                logger.error("pdp_device_trust_unavailable", exc_info=False)
                decision = AccessDecision.DENY
                reasons.append("Device trust verification service is unavailable (fail-closed).")

        # 4. Hard Override: explicitly REVOKED device
        if (
            decision is None
            and device_result is not None
            and device_result.trust_status == DeviceTrustStatus.REVOKED
        ):
            decision = AccessDecision.DENY
            reasons.append("Device is revoked and blocked from accessing enterprise resources.")

        # 5. Contextual Risk Assessment (Fail-Closed on unavailable or malformed response)
        if decision is None and device_result is not None:
            try:
                risk_result = risk_assessment_service.evaluate_risk(
                    db,
                    user_id,
                    device_result,
                    {
                        "resource_id": str(resource.id),
                        "resource_code": resource.code,
                        "sensitivity": resource.sensitivity.value,
                    },
                    request_meta,
                )
                if (
                    not isinstance(risk_result, RiskResult)
                    or not isinstance(risk_result.score, int)
                    or not (0 <= risk_result.score <= 100)
                    or not isinstance(risk_result.risk_level, RiskLevel)
                ):
                    raise ValueError("Malformed risk assessment result")
            except Exception:
                logger.error("pdp_risk_assessment_unavailable", exc_info=False)
                decision = AccessDecision.DENY
                reasons.append("Risk assessment service is unavailable (fail-closed).")

        # 6. Hard Override: HIGH / CRITICAL risk (70-100)
        if decision is None and risk_result is not None:
            if risk_result.score >= 70 or risk_result.risk_level in (
                RiskLevel.HIGH,
                RiskLevel.CRITICAL,
            ):
                decision = AccessDecision.DENY
                reasons.append("Contextual risk level is high/critical.")

        # 7. Dynamic Access Policy Evaluation (RBAC + ABAC)
        if decision is None and device_result is not None and risk_result is not None:
            policies = db.scalars(
                select(AccessPolicy)
                .where(
                    AccessPolicy.is_enabled.is_(True),
                    (AccessPolicy.resource_id == resource.id) | (AccessPolicy.resource_id.is_(None)),
                )
                .order_by(AccessPolicy.priority.asc())
            ).all()

            step_up_needed = False
            device_rank = DEVICE_TRUST_RANK[device_result.trust_status]

            for policy in policies:
                evaluated_policy_ids.append(str(policy.id))

                if (
                    policy.allowed_roles
                    and not is_admin
                    and not (set(user_roles) & set(policy.allowed_roles))
                ):
                    decision = AccessDecision.DENY
                    reasons.append(f"Role is not permitted by policy '{policy.name}'.")
                    break

                if (
                    policy.required_permission
                    and not is_admin
                    and policy.required_permission not in user_permissions
                ):
                    decision = AccessDecision.DENY
                    reasons.append(f"Required permission missing for policy '{policy.name}'.")
                    break

                if not _hour_within_window(now.hour, policy.allowed_hours_start, policy.allowed_hours_end):
                    decision = AccessDecision.DENY
                    reasons.append(f"Access outside allowed hours defined by policy '{policy.name}'.")
                    break

                if risk_result.score > policy.max_risk_score:
                    decision = AccessDecision.DENY
                    reasons.append(f"Risk score exceeds limit allowed by policy '{policy.name}'.")
                    break

                required_rank = DEVICE_TRUST_RANK[policy.min_device_trust]
                if device_rank < required_rank:
                    step_up_needed = True
                    reasons.append(
                        f"Device trust status ({device_result.trust_status.value}) is below "
                        f"policy requirement ({policy.min_device_trust.value})."
                    )

            # Resource baseline device trust & medium-risk checks
            if decision is None:
                if device_rank < DEVICE_TRUST_RANK[resource.min_device_trust]:
                    step_up_needed = True
                    reasons.append(
                        f"Device trust status ({device_result.trust_status.value}) requires verification."
                    )
                if risk_result.score >= 30 or risk_result.risk_level == RiskLevel.MEDIUM:
                    step_up_needed = True
                    reasons.append("Medium contextual risk requires Step-Up MFA verification.")

                if step_up_needed:
                    if step_up_verified:
                        decision = AccessDecision.ALLOW
                        reasons.append("Step-Up MFA verified; access granted upon re-evaluation.")
                    else:
                        decision = AccessDecision.STEP_UP_MFA
                else:
                    decision = AccessDecision.ALLOW
                    reasons.append("Identity, IAM permission, device trust, and risk checks passed.")

        assert decision is not None

        record = AccessRequest(
            user_id=user_id,
            session_id=session_id,
            device_id=device_result.device_id if device_result else None,
            resource_id=resource.id,
            decision=decision,
            risk_score=risk_result.score if risk_result else None,
            risk_level=risk_result.risk_level if risk_result else None,
            reasons=reasons,
            evaluated_policy_ids=evaluated_policy_ids,
            step_up_verified=step_up_verified,
        )
        db.add(record)
        db.commit()
        db.refresh(record)

        # Emit structured decision event (never blocks decision if monitoring fallback logs)
        monitoring_service.record_access_decision(
            db,
            {
                "event_type": "ACCESS_DECISION",
                "user_id": user_id,
                "device_id": record.device_id,
                "resource_id": resource.id,
                "decision": decision.value,
                "summary": f"PDP {decision.value} for {resource.name}",
                "details": {
                    "access_request_id": str(record.id),
                    "resource_code": resource.code,
                    "risk_score": record.risk_score,
                    "risk_level": record.risk_level.value if record.risk_level else None,
                    "step_up_verified": step_up_verified,
                    "reasons": reasons,
                },
            },
        )

        return AccessDecisionResponse(
            access_request_id=record.id,
            resource_id=resource.id,
            resource_code=resource.code,
            resource_name=resource.name,
            decision=decision,
            risk_score=record.risk_score,
            risk_level=record.risk_level,
            device_trust_status=device_result.trust_status if device_result else None,
            step_up_verified=step_up_verified,
            reasons=reasons,
            evaluated_policy_ids=evaluated_policy_ids,
            created_at=record.created_at,
        )

    @staticmethod
    def list_access_requests(
        db: Session,
        *,
        user_id: UUID | None = None,
        search: str | None = None,
        decision: AccessDecision | None = None,
        resource_id: UUID | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[AccessRequestHistoryItem], int, int]:
        base_stmt = (
            select(
                AccessRequest,
                User.email.label("user_email"),
                User.full_name.label("user_name"),
                Device.name.label("device_name"),
                Resource.name.label("resource_name"),
                Resource.code.label("resource_code"),
            )
            .join(User, AccessRequest.user_id == User.id)
            .join(Resource, AccessRequest.resource_id == Resource.id)
            .outerjoin(Device, AccessRequest.device_id == Device.id)
        )

        if user_id is not None:
            base_stmt = base_stmt.where(AccessRequest.user_id == user_id)
        if decision is not None:
            base_stmt = base_stmt.where(AccessRequest.decision == decision)
        if resource_id is not None:
            base_stmt = base_stmt.where(AccessRequest.resource_id == resource_id)
        if search and search.strip():
            term = f"%{search.strip()}%"
            base_stmt = base_stmt.where(
                or_(
                    User.email.ilike(term),
                    User.full_name.ilike(term),
                    Resource.name.ilike(term),
                    Resource.code.ilike(term),
                    Device.name.ilike(term),
                )
            )

        count_stmt = select(func.count()).select_from(base_stmt.subquery())
        total = int(db.scalar(count_stmt) or 0)
        total_pages = ceil(total / page_size) if total > 0 else 0
        offset = (page - 1) * page_size

        rows = db.execute(
            base_stmt.order_by(AccessRequest.created_at.desc()).offset(offset).limit(page_size)
        ).all()

        items = [
            AccessRequestHistoryItem(
                id=req.id,
                user_id=req.user_id,
                user_email=user_email,
                user_name=user_name,
                session_id=req.session_id,
                device_id=req.device_id,
                device_name=device_name,
                resource_id=req.resource_id,
                resource_name=resource_name,
                resource_code=resource_code,
                decision=req.decision,
                risk_score=req.risk_score,
                risk_level=req.risk_level,
                reasons=req.reasons,
                evaluated_policy_ids=req.evaluated_policy_ids,
                step_up_verified=req.step_up_verified,
                created_at=req.created_at,
            )
            for req, user_email, user_name, device_name, resource_name, resource_code in rows
        ]
        return items, total, total_pages
