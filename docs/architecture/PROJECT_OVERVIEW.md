# ZeroTrust – Enterprise Zero Trust Security Platform

## 1. Project Overview

ZeroTrust is a university group cybersecurity web application built around the **Zero Trust Security Model ("Never Trust, Always Verify")** for the simulated enterprise **ABC Technologies**. Instead of trusting a user session after login, every access request to a protected enterprise resource is continuously verified against identity, MFA standing, RBAC permissions, backend device trust, dynamic access policies, and backend-computed contextual risk.

The system is architected as a **Modular Monolith** (single FastAPI backend + React/Vite SPA + PostgreSQL 16 database) with 20 canonical database tables managed through a linear Alembic migration chain.

---

## 2. Problem Statement

Traditional perimeter-based access control relies heavily on initial authentication. Once a user logs in, sessions often retain broad access without continuously re-evaluating device trustworthiness, contextual anomalies, or changing access risk.

This exposes organizations to credential compromise, unmanaged or lost endpoints, lateral movement, and undetected insider threats. ZeroTrust addresses these gaps through real-time Policy Decision Point (PDP) and Policy Enforcement Point (PEP) verification backed by continuous telemetry.

---

## 3. Project Objectives

- Implement secure Identity and Access Management (IAM) with Argon2id password hashing and JWT + refresh token rotation.
- Provide TOTP Multi-Factor Authentication (MFA), recovery codes, and short-lived Step-Up MFA (`step_up_token`) challenges.
- Manage device registration, verification history, approval/untrust/revocation, and authoritative backend device trust lookups.
- Enforce dynamic Zero Trust access policies (`allowed_roles`, `required_permission`, `min_device_trust`, `max_risk_score`, `allowed_hours`).
- Calculate transparent, deterministic 0–100 contextual risk scores (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) on the backend.
- Detect abnormal user behaviour using deterministic rule-based UBA (`rule_based_uba_v1`) over login history and resource activities.
- Centralize security events, unified security alerts (`RISK`, `UBA`, `PDP`, `AUTH`), and immutable append-only audit logs.
- Deliver a role-aware React + Vite security command center and employee resource portal.

---

## 4. Core Features & Simulated Enterprise Portals

### Core Security Modules
1. **Authentication, Self-Registration & MFA** (TOTP setup, login OTP, Step-Up MFA, recovery codes)
2. **IAM / Role-Based Access Control (RBAC)** (roles, permissions, role-permission mappings)
3. **Admin User Management** (CRUD, search/filter/sort/pagination, status lifecycle, IAM role assignment)
4. **Device Trust Management** (`TRUSTED`, `PENDING`, `UNTRUSTED`, `REVOKED` + verification history)
5. **Risk Assessment Engine** (rule-based 0–100 scoring, explainable factors, risk-scoped alerts)
6. **User Behaviour Analytics (UBA)** (login history, activity monitoring, baselines, 6 deterministic anomaly rules, trend charts)
7. **Security Monitoring & Immutable Audit Logging** (events, unified alerts, append-only `audit_logs`)
8. **Dynamic Access Policies & Protected Resources (PDP / PEP)** (`ALLOW`, `STEP_UP_MFA`, `DENY`)
9. **Role-Aware Main Security Dashboard** (Admin Security Command Center vs. Employee Security & Resources Overview)

### ABC Technologies Protected Portals
1. **HR Management Portal** (`hr-portal` · `MEDIUM`)
2. **Finance Management Portal** (`finance-portal` · `HIGH`)
3. **IT Administration Portal** (`it-admin-portal` · `CRITICAL`)
4. **Internal Confidential Documents** (`internal-documents` · `CRITICAL`)
5. **Project Management Portal** (`project-portal` · `LOW`)

---

## 5. Target Users & Seeded RBAC Roles

ZeroTrust ships with **4 canonical seeded roles** defined in `INTEGRATION_CONTRACT.md`:

| Role | Primary Responsibilities & Access Scope |
| --- | --- |
| **Admin** | Full enterprise governance: IAM role/permission management, dynamic access policy CRUD, user CRUD & role assignment, device trust approval/revocation, SOC monitoring, alert triage, and audit log viewing. |
| **Security Analyst** | SOC operations: Device trust review/revocation, Risk Assessment monitoring, UBA anomaly investigation & resolution, Security Events, unified Security Alerts triage (acknowledge/resolve), read-only Audit Logs, and read-only policy inspection. |
| **Manager** | Departmental oversight: User directory visibility, team posture summary via the Command Center dashboard, and access to permitted departmental portals (e.g., HR / Finance / Projects) subject to live PDP checks. |
| **Employee** | Standard enterprise user: Self-registration, personal profile & MFA setup, personal device enrollment, accessing permitted ABC Technologies portals through continuous PDP/PEP verification, and reviewing personal access request history. |

---

## 6. Architecture & Security Guarantees

- **Zero Client Trust**: Backend schemas strictly ignore or reject client-submitted `risk_score`, `risk_level`, `trust_status`, `trust_score`, or `decision` payloads.
- **Hard DENY Overrides**: `INACTIVE`/`SUSPENDED` users, revoked sessions, `REVOKED` devices, missing IAM permissions, and risk scores ≥ 70 trigger mandatory `DENY` that cannot be bypassed by Step-Up MFA.
- **Append-Only Audit Trail**: `audit_logs` exposes read-only `GET /api/security/audit-logs` with no update or delete endpoints.

---

## 7. Honest Scope & Known Limitations

- **Browser-Only Device Posture (`is_simulated: true`)**: Web browsers cannot inspect native OS disk encryption (BitLocker/FileVault), EDR/antivirus agents, TPM attestation, or host firewalls without a native endpoint agent. ZeroTrust captures real HTTP/browser metadata (`User-Agent`, OS/browser hints, IP, persistent `X-Device-Id`) and flags simulated posture checks explicitly with `is_simulated: true` in both API payloads and UI badges.
- **IP-Based Approximate Location**: Unusual location checks use IP subnet-change heuristics (`/24` IPv4 / `/64` IPv6) rather than commercial GeoIP databases or GPS coordinates.
- **Deterministic Rule-Based Scoring & UBA (Not ML)**: Both the 0–100 Risk Assessment Engine (`rule_based_prototype_v1`) and User Behaviour Analytics (`rule_based_uba_v1`) use transparent, auditable, rule-based thresholds rather than trained machine learning models.
- **Dev-Mode Simulated Password Reset Delivery**: Email delivery is not bound to an external SMTP provider; password reset emits `demo_reset_token` only when `APP_ENV=development` and `DEBUG=true` (safely suppressed when `DEBUG=false` or in production).

---

## 8. Project Domain

- Cybersecurity & Zero Trust Architecture (NIST SP 800-207 inspired)
- Identity and Access Management (IAM / RBAC) & MFA
- Risk-Based Access Control (PDP / PEP)
- User Behaviour Analytics (UBA) & Security Operations Monitoring
