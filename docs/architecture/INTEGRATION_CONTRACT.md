# ZeroTrust – Shared Architecture & Integration Contract

> **Status:** Draft (Pending Sign-off by Minal & Ashinshana)  
> **Scope:** Planning & integration contract only — no application source code modified.  
> **Architecture:** Modular Monolith (Single FastAPI Application + React/Vite SPA + PostgreSQL)

---

## 1. Purpose & Architectural Principles

This document is the single source of truth agreed upon by **Minal** (`feature/auth-iam`) and **Ashinshana** (`feature/risk-device`) before backend implementation begins.

Core principles:
- **Never Trust, Always Verify:** Every protected resource request is evaluated continuously in real time against verified identity, MFA state, IAM permissions, backend device trust, dynamic policies, and backend-calculated contextual risk.
- **One Shared Backend:** ZeroTrust is a **modular monolith** (`backend/`). Both branches build on **one** FastAPI app, **one** Shared User Model (`users`), and **one** linear Alembic migration chain.
- **Web-Only Scope & Honest Limitations:** Browser clients can only supply web/HTTP metadata (e.g., User-Agent, OS family hint, browser version, IP, client-generated `device_id` UUID). Native OS posture checks (BitLocker/disk encryption, EDR/antivirus agent status, TPM attestation, host firewall) require an endpoint agent outside web scope and are explicitly flagged as `is_simulated: true` in the backend and UI.
- **Simulated Enterprise:** **ABC Technologies** with five protected portals:
  1. HR Management Portal
  2. Finance Management Portal
  3. IT Administration Portal
  4. Internal Confidential Documents
  5. Project Management Portal

---

## 2. Module & Ownership Boundaries

| Module / Capability | Branch Owner | API Prefix | Notes |
| --- | --- | --- | --- |
| Backend Foundation, DB Config, Alembic Init, Shared `User` Model, `backend/Dockerfile`, dev `docker-compose.yml` | Minal (`feature/auth-iam`) | `/health` | Merged to `main` at **Checkpoint 3** before Ashinshana Prompt 03 |
| Authentication & Employee Self-Registration | Minal (`feature/auth-iam`) | `/api/auth` | Registration, login, logout, JWT, refresh rotation, password reset, `/me` |
| MFA & Step-Up MFA | Minal (`feature/auth-iam`) | `/api/mfa` | TOTP setup/verify/disable, login MFA, recovery codes, `step_up_token` |
| IAM / RBAC Definitions & Auth Guards | Minal (`feature/auth-iam`) | `/api/iam` | Roles, permissions, role-permission mappings, `require_role`, `require_permission` |
| Protected Resources, Dynamic Policies, PDP & PEP | Minal (`feature/auth-iam`) | `/api/resources`, `/api/policies`, `/api/access` | Central decision engine (`ALLOW` / `STEP_UP_MFA` / `DENY`) & enforcement |
| Admin User Management & User-Role Assignment | Ashinshana (`feature/risk-device`) | `/api/users` | Admin CRUD, search/filter, status changes, assigning existing IAM roles to users (no self-registration) |
| Device Trust Management | Ashinshana (`feature/risk-device`) | `/api/devices` | Device registration, inventory, approval/revocation, verification history |
| Risk Assessment Engine | Ashinshana (`feature/risk-device`) | `/api/risk` | Rule-based 0–100 scoring, history, risk-scoped alerts (`source="RISK"`) |
| User Behaviour Analytics (UBA) | Ashinshana (`feature/risk-device`) | `/api/analytics` | Activity logs, login history, rule-based anomalies, user profiles |
| Security Monitoring, Alerts, Audit Logs & Dashboard Stats | Ashinshana (`feature/risk-device`) | `/api/security`, `/api/dashboard` | Events, unified alerts, append-only audit logs, dashboard KPIs |
| React + Vite Frontend (all modules) | Ashinshana (`feature/risk-device`) | `frontend/` | Consumes live FastAPI APIs; mock data removed from active views |

**Strict non-duplication rules:**
- Employee self-registration (`POST /api/auth/register`) belongs to **Minal**. Admin user CRUD (`POST/GET/PATCH/DELETE /api/users`) and user-role assignment (`POST/DELETE /api/users/{id}/roles`) belong to **Ashinshana**.
- Role/permission definitions belong to **Minal** (`/api/iam`). Ashinshana consumes existing roles only.
- One `users` table and one SQLAlchemy `User` model — never duplicated.

---

## 3. Shared User Model & Canonical Enums

### 3.1 Shared User Model (`users`)

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK, default `uuid4` | Immutable user identifier |
| `email` | `VARCHAR(255)` | UNIQUE, NOT NULL, indexed | Normalized lowercase email |
| `password_hash` | `VARCHAR(255)` | NOT NULL | Argon2id hash (never returned in API responses) |
| `full_name` | `VARCHAR(150)` | NOT NULL | Display name |
| `department` | `VARCHAR(100)` | NULLABLE | e.g., `HR`, `Finance`, `IT`, `Operations`, `Security` |
| `status` | `UserStatus` | NOT NULL, default `ACTIVE` | Account lifecycle status |
| `mfa_enabled` | `BOOLEAN` | NOT NULL, default `false` | Whether TOTP MFA is active |
| `failed_login_attempts` | `INTEGER` | NOT NULL, default `0` | Brute-force lockout counter |
| `locked_until` | `TIMESTAMPTZ` | NULLABLE | Temporary lockout expiration |
| `last_login_at` | `TIMESTAMPTZ` | NULLABLE | Timestamp of last successful login |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | Record creation time |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, auto-update | Last modification time |

### 3.2 Canonical Enums

- **`UserStatus`:** `ACTIVE`, `INACTIVE`, `SUSPENDED`  
  - Self-registered employees start as `ACTIVE` with the least-privilege `Employee` role.
  - `INACTIVE` and `SUSPENDED` accounts are rejected at login and always denied by the PDP.
- **`DeviceTrustStatus`:** `TRUSTED`, `PENDING`, `UNTRUSTED`, `REVOKED` *(do not use `BLOCKED` or `Unverified` in backend enums; frontend maps labels for display)*.
- **`RiskLevel`:**
  - `LOW`: `0–29`
  - `MEDIUM`: `30–69`
  - `HIGH`: `70–89`
  - `CRITICAL`: `90–100`
  - Scores `70–100` (`HIGH` or `CRITICAL`) map to `DENY`.
- **`AccessDecision`:** `ALLOW`, `STEP_UP_MFA`, `DENY`
- **`ResourceSensitivity`:** `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`
- **`AlertSource`:** `RISK`, `UBA`, `PDP`, `AUTH`
- **`AlertStatus`:** `OPEN`, `ACKNOWLEDGED`, `RESOLVED`
- **Seeded IAM Roles:** `Admin`, `Security Analyst`, `Manager`, `Employee`

---

## 4. PostgreSQL Database Schema (20 Canonical Tables)

All primary keys are `UUID` and all timestamps are `TIMESTAMPTZ` (UTC).

### 4.1 Tables by Owner

| Table | Owner | Key Columns / Relationships |
| --- | --- | --- |
| `users` | Minal (Shared) | Shared User Model (Section 3.1) |
| `roles` | Minal | `id`, `name` (UNIQUE), `description`, `is_system`, `created_at` |
| `permissions` | Minal | `id`, `code` (UNIQUE, e.g. `resource:finance:access`), `resource_type`, `action`, `description` |
| `user_roles` | Minal schema / Ashinshana API | Composite PK `(user_id FK -> users, role_id FK -> roles)`, `assigned_by`, `assigned_at` |
| `role_permissions` | Minal | Composite PK `(role_id FK -> roles, permission_id FK -> permissions)` |
| `sessions` | Minal | `id`, `user_id FK -> users`, `device_id FK -> devices (nullable)`, `refresh_token_hash`, `mfa_verified`, `ip_address`, `user_agent`, `expires_at`, `revoked_at`, `created_at` |
| `mfa_methods` | Minal | `id`, `user_id FK -> users`, `method_type` (`TOTP`), `secret_encrypted`, `is_enabled`, `verified_at`, `last_used_at` |
| `recovery_codes` | Minal | `id`, `user_id FK -> users`, `code_hash`, `used_at`, `created_at` |
| `resources` | Minal | `id`, `code` (UNIQUE), `name`, `department`, `sensitivity` (`ResourceSensitivity`), `required_permission`, `min_device_trust`, `is_active` |
| `access_policies` | Minal | `id`, `name`, `resource_id FK -> resources (nullable for global)`, `allowed_roles` (JSONB), `required_permission`, `min_device_trust`, `max_risk_score`, `allowed_hours_start`, `allowed_hours_end`, `priority`, `is_enabled` |
| `access_requests` | Minal | `id`, `user_id FK -> users`, `session_id FK -> sessions`, `device_id FK -> devices (nullable)`, `resource_id FK -> resources`, `decision` (`AccessDecision`), `risk_score`, `risk_level`, `reasons` (JSONB), `evaluated_policy_ids` (JSONB), `step_up_verified`, `created_at` |
| `devices` | Ashinshana | `id`, `user_id FK -> users`, `client_device_uuid` (UNIQUE per user), `name`, `device_type`, `os_family`, `os_version`, `browser`, `ip_address`, `network_zone`, `trust_status` (`DeviceTrustStatus`), `trust_score` (0–100), `posture_snapshot` (JSONB, `is_simulated: true`), `last_seen_at`, `created_at` |
| `device_verification_history` | Ashinshana | `id`, `device_id FK -> devices`, `previous_status`, `new_status`, `changed_by FK -> users (nullable)`, `reason`, `created_at` |
| `risk_assessments` | Ashinshana | `id`, `user_id FK -> users`, `device_id FK -> devices (nullable)`, `access_request_id FK -> access_requests (nullable)`, `score` (0–100), `risk_level` (`RiskLevel`), `recommended_action` (`AccessDecision`), `factors` (JSONB), `created_at` |
| `user_activities` | Ashinshana | `id`, `user_id FK -> users`, `device_id FK -> devices (nullable)`, `action`, `resource_code`, `outcome`, `ip_address`, `metadata` (JSONB), `created_at` |
| `login_history` | Ashinshana | `id`, `user_id FK -> users (nullable for unknown email)`, `email_attempted`, `device_id FK -> devices (nullable)`, `success`, `failure_reason`, `ip_address`, `user_agent`, `created_at` |
| `anomalies` | Ashinshana | `id`, `user_id FK -> users`, `anomaly_type`, `severity`, `score` (0–100), `description`, `signal_data` (JSONB), `detected_at`, `resolved_at` |
| `security_events` | Ashinshana | `id`, `event_type`, `severity`, `user_id FK -> users (nullable)`, `device_id FK -> devices (nullable)`, `resource_id FK -> resources (nullable)`, `decision` (nullable), `summary`, `details` (JSONB), `created_at` |
| `security_alerts` | Ashinshana | **Unified alert queue:** `id`, `source` (`RISK` / `UBA` / `PDP` / `AUTH`), `severity`, `status` (`OPEN` / `ACKNOWLEDGED` / `RESOLVED`), `title`, `description`, `user_id FK -> users (nullable)`, `related_event_id FK -> security_events (nullable)`, `related_assessment_id FK -> risk_assessments (nullable)`, `acknowledged_by FK -> users (nullable)`, `resolved_at`, `created_at` |
| `audit_logs` | Ashinshana | **Append-only:** `id`, `actor_user_id FK -> users (nullable)`, `action`, `target_type`, `target_id`, `ip_address`, `metadata` (JSONB), `created_at` (no UPDATE/DELETE API endpoints) |

> **Migration Order Note:** `sessions.device_id` and `access_requests.device_id` reference `devices.id`. In Checkpoint 3 (Minal Prompt 03), keep `device_id` as a nullable `UUID` column (or add the FK constraint in Ashinshana's Prompt 04 migration once `devices` exists) so the initial Alembic migration executes cleanly without circular dependencies.

### 4.2 High-Level ERD

```mermaid
erDiagram
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : assigned_to
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : included_in
    users ||--o{ sessions : owns
    users ||--o{ mfa_methods : configures
    users ||--o{ recovery_codes : stores
    users ||--o{ devices : registers
    devices ||--o{ device_verification_history : tracks
    resources ||--o{ access_policies : governed_by
    users ||--o{ access_requests : submits
    devices ||--o{ access_requests : from_device
    resources ||--o{ access_requests : targets
    access_requests ||--o| risk_assessments : scored_by
    users ||--o{ user_activities : performs
    users ||--o{ login_history : attempts
    users ||--o{ anomalies : triggers
    security_events ||--o{ security_alerts : raises
    risk_assessments ||--o{ security_alerts : raises
    users ||--o{ audit_logs : actor
```

---

## 5. End-to-End Zero Trust Access Workflow (PDP / PEP)

```mermaid
sequenceDiagram
    actor User as Employee (Browser)
    participant FE as React + Vite UI
    participant Auth as Auth / MFA / IAM
    participant PEP as PEP Dependency
    participant PDP as PolicyDecisionService
    participant DT as DeviceTrustService
    participant Risk as RiskAssessmentService
    participant Mon as SecurityMonitoringService

    User->>FE: Request ABC Technologies Resource
    FE->>PEP: POST /api/access/request (Bearer JWT, X-Device-Id, optional step_up_token)
    PEP->>Auth: Validate JWT, session not revoked, user status == ACTIVE
    Auth-->>PEP: Verified identity + roles + permissions + mfa_verified
    PEP->>PDP: Evaluate(user, session, resource, client_device_uuid, step_up_token)
    PDP->>DT: get_device_trust(user_id, client_device_uuid)
    DT-->>PDP: DeviceTrustResult (TRUSTED/PENDING/UNTRUSTED/REVOKED)
    PDP->>Risk: evaluate_risk(user_id, device_id, resource_id, request_context)
    Risk-->>PDP: RiskResult (0-100, LOW/MEDIUM/HIGH/CRITICAL, factors)
    PDP->>PDP: Hard overrides + dynamic policies evaluation
    PDP->>Mon: record_access_decision(event + audit log + alert if HIGH/CRITICAL/DENY)
    alt Decision == ALLOW
        PDP-->>FE: 200 OK { decision: "ALLOW", access_request_id, grant }
        FE->>PEP: GET/POST /api/resources/{id}/access
        PEP-->>FE: Protected Resource Data
    else Decision == STEP_UP_MFA
        PDP-->>FE: 200 OK { decision: "STEP_UP_MFA", access_request_id, reasons }
        FE->>Auth: POST /api/mfa/step-up { access_request_id, otp_code }
        Auth-->>FE: { step_up_token, expires_at }
        FE->>PEP: Re-submit POST /api/access/request { resource_id, step_up_token }
        Note over PDP: Re-evaluates all signals; MFA alone never overrides DENY
    else Decision == DENY
        PDP-->>FE: 403 Forbidden { decision: "DENY", reasons (sanitized) }
    end
```

### Hard Override Rules (Evaluated Before Policies & Score)
Always return `DENY` — even if risk score is `0` or `step_up_token` is valid — when:
1. User account is `INACTIVE` or `SUSPENDED`.
2. Session is expired or revoked.
3. Device status is `REVOKED`.
4. Required IAM permission for the target resource is missing.
5. Mandatory context service (Device Trust or Risk Assessment) fails or returns malformed data on `HIGH`/`CRITICAL` resources (fail-closed).

---

## 6. Internal In-Process Service Contracts (Modular Monolith)

Because all modules run in a single FastAPI process, Minal's PDP/PEP calls Ashinshana's modules via typed Python service interfaces (with safe fallback/adapter stubs only before Ashinshana merges her modules):

| Provider | Interface / Method | Inputs | Output DTO |
| --- | --- | --- | --- |
| Device Trust | `DeviceTrustService.get_device_trust(db, user_id, client_device_uuid)` | `UUID`, `str` | `DeviceTrustResult(device_id, trust_status, trust_score, is_simulated_posture, last_seen_at)` |
| Risk Engine | `RiskAssessmentService.evaluate_risk(db, user_id, device_result, resource_context, request_meta)` | User, device, resource, IP, timestamp | `RiskResult(assessment_id, score, risk_level, recommended_action, factors)` |
| UBA | `AnalyticsService.get_anomaly_flags(db, user_id, window_minutes)` | `UUID`, `int` | `AnomalySummary(active_count, max_severity, has_abnormal_activity, flags)` |
| Monitoring | `SecurityMonitoringService.record_access_decision(db, event_payload)` | Decision event DTO | `SecurityEvent` (also writes `audit_logs` & optional `security_alerts`) |
| Monitoring | `SecurityMonitoringService.record_audit_log(db, actor_id, action, target_type, target_id, metadata)` | Actor & target metadata | `AuditLog` |

### Risk Scoring Weights (Documented Rule-Based Prototype, Total = 100)
Matches `origin/feature/risk-device:frontend/src/data/riskAssessments.js`:
- `unknown_device`: **25**
- `unusual_location`: **20**
- `repeated_failed_logins`: **20**
- `abnormal_activity` (from UBA): **15**
- `unusual_time`: **10**
- `device_posture_issue` (simulated): **10**

---

## 7. External REST API Contracts

All APIs live under `/api`. Frontend `.env.example` sets `VITE_API_BASE_URL=/api` (Vite dev proxy forwards `/api` → `http://127.0.0.1:8000`), so **Axios client calls MUST omit the leading `/api`** (e.g., `api.post('/auth/login', ...)` to avoid `/api/api/...`).

### 7.1 Auth, MFA, IAM, Policies, Resources & Access (`feature/auth-iam`)
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/refresh`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
  - Password reset uses a **dev-only simulated delivery** (server-side log stub or explicitly flagged demo mode); raw reset tokens are never returned in production mode.
- **MFA:** `POST /api/mfa/setup`, `POST /api/mfa/verify-setup`, `POST /api/mfa/verify-login`, `POST /api/mfa/step-up` *(returns `step_up_token`)*, `POST /api/mfa/disable`, `GET /api/mfa/status`
- **IAM:** `GET/POST/PATCH/DELETE /api/iam/roles`, `GET/POST /api/iam/permissions`, `POST/DELETE /api/iam/roles/{id}/permissions`
- **Resources:** `GET /api/resources`, `GET /api/resources/{id}`, `GET/POST /api/resources/{id}/access` *(PEP-protected)*
- **Policies:** `GET/POST/PATCH/DELETE /api/policies` *(Admin only)*
- **Access (PDP):** `POST /api/access/request` *(accepts `resource_id`, optional `step_up_token` body field or `X-Step-Up-Token` header; ignores any client-submitted `risk_score` / `trust_status`)*, `GET /api/access/requests` *(history)*

### 7.2 Users, Devices, Risk, UBA, Security Monitoring & Dashboard (`feature/risk-device`)
- **Users:** `GET/POST /api/users`, `GET/PATCH/DELETE /api/users/{id}`, `GET/PATCH /api/users/me/profile`, `POST/DELETE /api/users/{id}/roles`, `POST /api/users/{id}/activate`, `POST /api/users/{id}/deactivate`
- **Devices:** `POST /api/devices/register`, `GET /api/devices`, `GET /api/devices/{id}`, `POST /api/devices/{id}/approve`, `POST /api/devices/{id}/untrust`, `POST /api/devices/{id}/revoke`, `POST /api/devices/{id}/heartbeat`
- **Risk:** `POST /api/risk/evaluate`, `GET /api/risk/assessments`, `GET /api/risk/assessments/{id}`, `GET /api/risk/stats`, `GET /api/risk/alerts`, `POST /api/risk/alerts/{id}/acknowledge` *(scoped to `security_alerts` where `source="RISK"`)*
- **UBA:** `GET /api/analytics/activities`, `GET /api/analytics/login-history`, `GET /api/analytics/anomalies`, `GET /api/analytics/users/{id}/profile`, `GET /api/analytics/trends`
- **Security Monitoring:** `GET /api/security/events`, `GET /api/security/events/{id}`, `GET /api/security/alerts`, `POST /api/security/alerts/{id}/acknowledge`, `POST /api/security/alerts/{id}/resolve`, `GET /api/security/audit-logs` *(read-only)*
- **Dashboard:** `GET /api/dashboard/stats` *(live aggregates across users, devices, sessions, risk, decisions, alerts, and events)*

### 7.3 Web Client `device_id` Lifecycle
- On first load, the React app generates a persistent browser UUID (`localStorage.getItem('zt_device_id')`).
- Axios attaches `X-Device-Id: <uuid>` on `/auth/login`, `/access/request`, and `/resources/{id}/access`.
- When an authenticated user accesses the platform from an unrecognized `client_device_uuid`, the backend creates/records it with status `PENDING` (never auto-`TRUSTED`).

### 7.4 Alignment with Existing `origin/feature/risk-device` Frontend
Inspected files on `origin/feature/risk-device`:
- `frontend/src/config/env.js`: Uses `VITE_API_BASE_URL` (default `/api`), `VITE_USE_API`, and proxy target `http://127.0.0.1:8000`.
- `frontend/src/data/devices.js`: Currently uses display strings `['Trusted', 'Unverified', 'Blocked']`; frontend mapping layer should convert canonical backend enums `TRUSTED` → `Trusted`, `PENDING` → `Pending`, `UNTRUSTED` → `Unverified`, `REVOKED` → `Revoked`.
- `frontend/src/data/riskAssessments.js`: Uses 3 bands (`Low`, `Medium`, `High` 70–100) and the exact 6 prototype factor weights totaling 100. `dashboard.js` already uses 4 bands (`Low`, `Medium`, `High`, `Critical`). Standardize all views to the 4 canonical `RiskLevel` bands.
- `frontend/src/data/dashboard.js`: Expects `metrics`, `activity` (`24h`/`7d`/`30d`), `riskDistribution`, `averageRisk`, `events`.

---

## 8. Standardized API Response & Error Format

### 8.1 Paginated List Response
```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "page_size": 20,
  "total_pages": 0
}
```

### 8.2 Standard Error Response
```json
{
  "error": {
    "code": "ACCESS_DENIED",
    "message": "Access denied by Zero Trust policy.",
    "details": {},
    "request_id": "uuid"
  }
}
```
- Never include stack traces, SQL errors, password hashes, TOTP secrets, raw tokens, or internal scoring thresholds in error responses.

---

## 9. Security Rules & Fail-Closed Behaviour

1. **Zero Client Trust:** Request schemas for `/api/access/request`, `/api/devices/*`, and `/api/risk/*` MUST ignore or reject client-submitted `risk_score`, `risk_level`, `trust_status`, `trust_score`, or `decision` fields.
2. **Fail-Closed:** If Device Trust or Risk Assessment is unavailable, times out, or returns invalid data:
   - `HIGH` / `CRITICAL` resources → `DENY` and emit a `security_event` + `security_alert`.
   - `LOW` / `MEDIUM` resources → follow strict policy fallback (default `DENY` unless explicitly configured otherwise).
3. **Secrets & Token Hygiene:** Store only Argon2id password hashes, encrypted TOTP secrets, and hashed refresh tokens / recovery codes. Never log secrets, OTPs, or JWTs.
4. **Audit Immutability:** `audit_logs` has no `PATCH` or `DELETE` API endpoints.
5. **Privilege Escalation Prevention:** Non-admin users cannot modify higher-privilege roles, grant themselves permissions, or access another user's private resources.

---

## 10. Branch Sync Checkpoints

- **Checkpoint 1 (Completed):** Sync `feature/auth-iam` with `main` before Prompt 01.
- **Checkpoint 2:** Both Minal and Ashinshana approve this `INTEGRATION_CONTRACT.md`; commit and merge to `main`, then pull into both branches.
- **Checkpoint 3:** Minal completes Prompt 03 (`backend/` skeleton, DB config, Alembic init, Shared `User` Model, `backend/Dockerfile`, dev `docker-compose.yml`) and merges to `main`. Ashinshana pulls `main` into `feature/risk-device` **before** running Ashinshana Prompt 03.
- **Checkpoint 4:** Cross-branch integration and end-to-end testing (Auth → MFA → IAM → Device Trust → Risk → UBA → PDP/PEP → Step-Up MFA → Security Monitoring → React UI) before final merge to `main`.

---

## 11. Sign-Off

- [ ] **Minal** (`feature/auth-iam`) — Reviewed & Approved
- [ ] **Ashinshana** (`feature/risk-device`) — Reviewed & Approved
