# ZeroTrust – Backend Technical Guide (`feature/auth-iam`)

> **Source of Truth:** Reflects only the code actually implemented and verified on `feature/auth-iam` (Prompts 03–09). Cross-branch modules owned by `feature/risk-device` (User Management, Device Trust, Risk Engine, UBA, Security Monitoring) are explicitly marked as external/fallback-adapted until merged.

---

## 1. Backend Architecture & Folder Structure

ZeroTrust is implemented as a **modular monolith** using **Python 3.12**, **FastAPI**, **SQLAlchemy 2.x**, **Alembic**, and **PostgreSQL**.

```text
backend/
├── alembic/
│   ├── env.py
│   ├── script.py.mako
│   └── versions/
│       └── 0001_initial_auth_iam_foundation.py
├── alembic.ini
├── app/
│   ├── main.py                      # FastAPI factory, CORS, lifespan seeding, routers
│   ├── core/
│   │   ├── config.py                # pydantic-settings (.env)
│   │   ├── enums.py                 # Canonical StrEnums (UserStatus, DeviceTrustStatus, RiskLevel, ...)
│   │   ├── exceptions.py            # AppException + standardized {"error": {...}} handlers
│   │   ├── logging.py               # Structured JSON logger with secret/token/OTP redaction
│   │   └── security.py              # Argon2id, JWT, Fernet MFA encryption, recovery codes, rate limiter
│   ├── database/
│   │   ├── base.py                  # DeclarativeBase, UUIDPrimaryKeyMixin, TimestampMixin, PortableJSON
│   │   ├── session.py               # Engine, SessionLocal, get_db
│   │   └── models.py                # Central model registry for Alembic
│   ├── models/
│   │   ├── user.py                  # Shared User Model (`users`)
│   │   ├── auth.py                  # `sessions`
│   │   ├── mfa.py                   # `mfa_methods`, `recovery_codes`
│   │   ├── iam.py                   # `roles`, `permissions`, `user_roles`, `role_permissions`
│   │   └── policy.py                # `resources`, `access_policies`, `access_requests`
│   ├── schemas/                     # Pydantic v2 request/response schemas
│   ├── services/
│   │   ├── auth_service.py          # Registration, login, refresh rotation, logout, password reset
│   │   ├── mfa_service.py           # TOTP setup, login verification, recovery codes, Step-Up MFA
│   │   ├── iam_service.py           # Baseline RBAC seeding, role/permission CRUD, escalation guards
│   │   ├── policy_engine.py         # ABC Technologies resources, dynamic policies, Central PDP
│   │   └── integrations.py          # Typed Protocols + fallback adapters + register_integration_services()
│   ├── middleware/
│   │   └── request_context.py       # X-Request-Id + safe structured HTTP access logs
│   └── api/
│       ├── deps.py                  # AuthContext, get_current_auth_context, require_role, require_permission
│       ├── pep.py                   # Reusable enforce_resource_access PEP dependency
│       ├── health.py                # GET /health
│       └── routers/                 # auth.py, mfa.py, iam.py, policies.py, resources.py, access.py
├── tests/                           # 31 automated pytest unit, integration, and OWASP security tests
├── Dockerfile
├── pyproject.toml
├── requirements.txt
└── .env.example
```

---

## 2. Authentication & Self-Registration Guide

- **Password Policy & Hashing:** Minimum 8 characters (max 128), requiring uppercase, lowercase, digit, and special character. Passwords are hashed with **Argon2id** (`argon2-cffi`, `Type.ID`). Unknown emails trigger constant-time dummy Argon2id verification.
- **Employee Self-Registration (`POST /api/auth/register`):** Normalizes email to lowercase, rejects duplicates (`409 EMAIL_ALREADY_REGISTERED`), sets initial status to `ACTIVE`, and assigns the least-privilege `Employee` role. Admin user CRUD is intentionally excluded (owned by `feature/risk-device`).
- **Login & Brute-Force Protection (`POST /api/auth/login`):**
  - Sliding-window rate limiting (`20` requests / `60s` per IP).
  - Account lockout after `5` consecutive failed attempts for `15` minutes (`429 ACCOUNT_LOCKED`).
  - `INACTIVE` and `SUSPENDED` accounts are rejected (`403`).
  - Reads optional `device_id` body field or `X-Device-Id` header and stores it on `sessions.device_id`.
  - If `user.mfa_enabled` is `True`, returns `mfa_required: true` + short-lived `mfa_token` (5 min) without issuing full session tokens.
- **JWT & Refresh Token Rotation:**
  - Access JWT claims: `sub`, `roles`, `session_id`, `mfa_verified`, `type="access"`, `iat`, `exp` (15 min default).
  - Opaque refresh tokens are stored as SHA-256 hashes in `sessions.refresh_token_hash` (7 days default).
  - `POST /api/auth/refresh` rotates the refresh token hash immediately so replaying an old refresh token fails (`401 INVALID_REFRESH_TOKEN`).
  - `POST /api/auth/logout` sets `sessions.revoked_at`, immediately invalidating both the access JWT and refresh token.
- **Password Reset:** `POST /api/auth/forgot-password` returns a generic `200` (no email enumeration). The reset JWT embeds a fingerprint of the current `password_hash`, making it automatically single-use. `POST /api/auth/reset-password` updates the Argon2id hash, clears lockouts, and revokes all active sessions.
  - *Demo Limitation:* No SMTP provider is configured. `demo_reset_token` is returned **only** when `APP_ENV=development` and `DEBUG=true`.

---

## 3. MFA & Step-Up MFA Guide

- **TOTP Setup (`POST /api/mfa/setup` & `POST /api/mfa/verify-setup`):**
  - Generates a base32 secret via `PyOTP`, encrypts it at rest using **Fernet** (`MFA_ENCRYPTION_KEY`), and returns an `otpauth://` provisioning URI for QR rendering.
  - MFA activates only after a valid 6-digit OTP is submitted, at which point 8 single-use recovery codes (`XXXX-XXXX`) are generated, stored as user-bound SHA-256 hashes in `recovery_codes`, and returned once.
- **MFA Login Verification (`POST /api/mfa/verify-login`):** Exchanges `mfa_token` + valid TOTP code or single-use recovery code for full session tokens with `mfa_verified: true`.
- **Step-Up MFA (`POST /api/mfa/step-up`):** For already-authenticated users facing a PDP `STEP_UP_MFA` decision, verifies a fresh TOTP code and returns a short-lived `step_up_token` (`type="step_up_mfa"`, 5 min) bound to `user_id`, `session_id`, and optional `access_request_id`.
- **Security Controls:**
  - 5-attempt/60s OTP rate limiting (`429 RATE_LIMIT_EXCEEDED`).
  - Same-30s-window OTP replay guard (`401 OTP_ALREADY_USED`).
  - `POST /api/mfa/disable` requires both Argon2id password verification and a valid OTP or recovery code.

---

## 4. IAM (RBAC) Guide

- **Baseline Seeded Roles (`is_system=True`, idempotent on startup):**
  1. `Admin` — all 18 permissions.
  2. `Security Analyst` — `iam:read`, `devices:read/manage`, `risk:read/manage`, `analytics:read`, `security:read/manage`, `policies:read`, `resource:documents:access`, `resource:projects:access`.
  3. `Manager` — `users:read`, `devices:read`, `resource:hr:access`, `resource:finance:access`, `resource:documents:access`, `resource:projects:access`.
  4. `Employee` — `resource:documents:access`, `resource:projects:access`.
- **Reusable Authorization Guards (`app/api/deps.py`):**
  - `get_current_auth_context`: validates Bearer JWT, live session revocation/expiry, `UserStatus.ACTIVE`, and loads roles + permissions.
  - `require_role(*roles)` and `require_permission(*permissions)`: standardize `401`/`403` enforcement across routers.
- **Privilege Escalation Prevention:** System roles cannot be renamed or deleted. Non-admin actors (even if delegated `iam:manage`) cannot modify higher/equal-rank roles or grant permissions they do not themselves possess (`403 PRIVILEGE_ESCALATION_BLOCKED`).
- **Ownership Boundary:** Assigning existing roles to users (`/api/users/{id}/roles`) is owned by `feature/risk-device`.

---

## 5. Central Zero Trust Policy Engine (PDP / PEP) & Protected Resources

### 5.1 Seeded ABC Technologies Protected Resources
| Code | Name | Department | Sensitivity | Required Permission | Min Device Trust |
| --- | --- | --- | --- | --- | --- |
| `hr-portal` | HR Management Portal | HR | `HIGH` | `resource:hr:access` | `TRUSTED` |
| `finance-portal` | Finance Management Portal | Finance | `CRITICAL` | `resource:finance:access` | `TRUSTED` |
| `it-admin-portal` | IT Administration Portal | IT | `CRITICAL` | `resource:it_admin:access` | `TRUSTED` |
| `internal-documents` | Internal Confidential Documents | Operations | `MEDIUM` | `resource:documents:access` | `TRUSTED` |
| `project-portal` | Project Management Portal | Operations | `LOW` | `resource:projects:access` | `PENDING` |

### 5.2 PDP Evaluation Pipeline (`POST /api/access/request`)
1. **Tamper Resistance:** `AccessRequestInput` uses `extra="forbid"`, rejecting client-injected `risk_score`, `trust_status`, or `decision` fields (`422`).
2. **Hard Overrides (always `DENY`):** inactive resource, missing IAM permission, `REVOKED` device, `HIGH`/`CRITICAL` risk (`70–100`), inactive/suspended account, or revoked session.
3. **Fail-Closed Resilience:** Any exception or malformed response from Device Trust or Risk Assessment immediately resolves to `DENY` and records the decision.
4. **Dynamic Policies (`/api/policies`):** Evaluates enabled policies ordered by `priority ASC` (allowed roles, required permission, UTC allowed hours, max risk score, min device trust).
5. **Step-Up MFA Re-evaluation:** Medium risk (`30–69`) or sub-`TRUSTED` device trust returns `STEP_UP_MFA`. Submitting a valid `step_up_token` (bound to user, session, and request) allows re-evaluation to `ALLOW` only if all hard overrides and policy limits pass.
6. **PEP Enforcement (`app/api/pep.py`):** `GET`/`POST /api/resources/{id}/access` depends on `enforce_resource_access`, returning simulated portal data only when the PDP returns `ALLOW`.

### 5.3 Cross-Branch Integration Adapters (`app/services/integrations.py`)
Until `feature/risk-device` is merged, the PDP uses:
- `FallbackDeviceTrustAdapter` (returns `PENDING` if `X-Device-Id` is supplied, else `UNTRUSTED`)
- `FallbackRiskAssessmentAdapter` (simple rule-based fallback scoring)
- `FallbackSecurityMonitoringAdapter` (structured JSON logging)

At Checkpoint 4, call `register_integration_services(device_trust=..., risk_assessment=..., security_monitoring=...)` during app startup to wire Ashinshana's live services directly in-process.

---

## 6. Database Schema & Shared User Model Reference

Initial migration: `backend/alembic/versions/0001_initial_auth_iam_foundation.py` (`0001_initial_foundation`, single head).

- **11 tables implemented:** `users` (Shared User Model), `roles`, `permissions`, `user_roles`, `role_permissions`, `sessions`, `mfa_methods`, `recovery_codes`, `resources`, `access_policies`, `access_requests`.
- All primary keys are `UUID`; all timestamps are UTC `TIMESTAMPTZ`; `PortableJSON` compiles to PostgreSQL `JSONB` (and `JSON` on SQLite for unit tests).
- `sessions.device_id` and `access_requests.device_id` are nullable `UUID` columns ready for Ashinshana's `devices` table foreign-key migration.

---

## 7. Setup, Migration, Testing & Frontend Integration Guide

### Local Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env with PostgreSQL DATABASE_URL, JWT_SECRET_KEY, and MFA_ENCRYPTION_KEY
```

### Migrations & Server Startup
```powershell
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```
- Swagger UI: `http://127.0.0.1:8000/docs`
- Health check: `GET http://127.0.0.1:8000/health`

### Running Tests & Linter
```powershell
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\python.exe -m pytest -v
```
*(31 automated tests passing across `test_health.py`, `test_auth.py`, `test_mfa.py`, `test_iam.py`, `test_policy_engine.py`, `test_integration_e2e.py`, and `test_security_owasp.py`.)*

### Frontend Integration (`feature/risk-device`)
- CORS allows `http://localhost:5173` and `http://127.0.0.1:5173` by default (`CORS_ORIGINS`).
- With `VITE_API_BASE_URL=/api`, Axios client paths must omit `/api` (e.g., `/auth/login`, `/mfa/step-up`, `/access/request`).
- Persist a browser `device_id` UUID in `localStorage` and attach `X-Device-Id` on `/auth/login`, `/access/request`, and `/resources/{id}/access`.
- Attach `X-Step-Up-Token` (or `step_up_token` in JSON body) after Step-Up MFA completes.
