# ZeroTrust – Enterprise Zero Trust Security Platform

A full-stack university cybersecurity platform implementing the **Zero Trust Security Model ("Never Trust, Always Verify")** for the simulated enterprise **ABC Technologies**.

> **Implemented Architecture:** Modular Monolith — **FastAPI** (Python 3.12+/3.13, **12 live API modules** + in-process PDP/PEP + live Auth/MFA → UBA/Risk/Monitoring telemetry) + **PostgreSQL 16** (SQLAlchemy 2.0, **20 canonical tables**, Alembic `0001 → 0003`) + **React 19 / Vite 8 / Tailwind CSS v4 / Recharts 3** (**24 live views**, zero mock fallbacks) behind an **Nginx** reverse proxy.

---

## 1. Architecture & Module Ownership

Both feature branches (`feature/auth-iam` and `feature/risk-device`) are fully integrated on `dev` into one FastAPI modular monolith, one Shared `User` model (`users`), and one linear Alembic migration chain (see [INTEGRATION_CONTRACT.md](docs/architecture/INTEGRATION_CONTRACT.md), [PROJECT_OVERVIEW.md](docs/architecture/PROJECT_OVERVIEW.md), and [API_REFERENCE.md](docs/backend/API_REFERENCE.md)):

| Original Branch | Owner | Integrated Modules & API Prefixes |
| --- | --- | --- |
| `feature/auth-iam` | Minal | Backend foundation & PostgreSQL setup (`/health`), Auth & Self-Registration (`/api/auth`), TOTP MFA & Step-Up MFA (`/api/mfa`), IAM/RBAC (`/api/iam`), Protected Resources (`/api/resources`), Dynamic Policies (`/api/policies`), Central PDP/PEP (`/api/access`) |
| `feature/risk-device` | Ashinshana | Admin User Management (`/api/users`), Device Trust Management (`/api/devices`), Risk Assessment Engine (`/api/risk`), User Behaviour Analytics (`/api/analytics`), Security Monitoring, Unified Alerts & Append-Only Audit Logs (`/api/security`), Main Dashboard Stats (`/api/dashboard`), **Complete React + Vite Frontend (24 views)**, Full-Stack Docker & Nginx packaging |

### Live In-Process Telemetry Pipeline
- **Auth & MFA → UBA / Monitoring / Audit:** Successful & failed logins, lockouts, TOTP MFA verifications, and password resets emit live records into `login_history`, `security_events`, `anomalies`, `security_alerts`, and immutable `audit_logs`.
- **PDP/PEP → Device Trust / Risk / UBA / Monitoring:** Every `POST /api/access/request` evaluates verified identity, RBAC permissions, authoritative backend device trust (`TRUSTED` / `PENDING` / `UNTRUSTED` / `REVOKED`), UBA anomaly flags, 0–100 contextual risk score, and dynamic policies, recording enriched access decisions and emitting unified alerts on high-risk or `DENY` outcomes.

### Seeded IAM Roles (4 Roles, 18 Permissions)
- **`Admin`** — Full system, IAM, dynamic policy, user, device, and SOC administration
- **`Security Analyst`** — SOC triage across Devices, Risk, UBA, Security Events, Alerts, and Read-Only Audit Logs
- **`Manager`** — User directory visibility, Command Center summary, and departmental portals
- **`Employee`** — Self-registration, profile, MFA setup, device enrollment, protected resources, and personal access history

### ABC Technologies Protected Portals (5 Seeded Resources)
1. **HR Management Portal** (`hr-portal` · `MEDIUM`)
2. **Finance Management Portal** (`finance-portal` · `HIGH`)
3. **IT Administration Portal** (`it-admin-portal` · `CRITICAL`)
4. **Internal Confidential Documents** (`internal-documents` · `CRITICAL`)
5. **Project Management Portal** (`project-portal` · `LOW`)

---

## 2. Quick Start with Docker Compose (Recommended)

Run the full containerized stack (**PostgreSQL 16 + FastAPI + React/Nginx**):

```bash
# 1. Build and start PostgreSQL, FastAPI (auto-runs Alembic migrations & baseline seed), and React/Nginx
docker compose up --build -d

# 2. Bootstrap the Admin account, 3 demo users (analyst, manager, employee), and baseline policies (idempotent)
docker compose exec backend python scripts/seed_demo.py --admin-email admin@abctech.com --generate-password --with-demo-users

# 3. Open the application
# Frontend SPA (via Nginx) : http://localhost:5173
# FastAPI OpenAPI Docs     : http://localhost:8000/docs
# Health Check (Nginx)     : http://localhost:5173/health
# Health Check (Direct)    : http://localhost:8000/health
```

- **Idempotency:** Re-running `seed_demo.py` or `docker compose restart` creates zero duplicate users, roles, portals, or policies.
- **Dev-Mode Password Reset Testing (Optional):** By default `DEBUG=false` safely suppresses raw reset tokens. To test the simulated dev-only `demo_reset_token` forgot-password flow locally, run with `DEBUG=true` (`APP_ENV=development`).
- **Environment Overrides:** Override `POSTGRES_PASSWORD`, `JWT_SECRET_KEY`, and `MFA_ENCRYPTION_KEY` via a root `.env` file (gitignored) outside local development. Never use default dev secrets in production.

---

## 3. Optional Local Development Setup (Without Full Docker)

### Backend (FastAPI + PostgreSQL + Alembic)
```bash
cd backend
cp .env.example .env
# Edit backend/.env with PostgreSQL DATABASE_URL and strong random JWT_SECRET_KEY / MFA_ENCRYPTION_KEY

python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt

# Start PostgreSQL only via Docker (if not installed locally)
docker compose up -d postgres

# Apply linear Alembic migrations (0001 -> 0002 -> 0003)
alembic upgrade head

# Bootstrap Admin & demo accounts
python scripts/seed_demo.py --admin-email admin@abctech.com --generate-password --with-demo-users

# Start FastAPI dev server on http://127.0.0.1:8000
uvicorn app.main:app --reload --port 8000
```

### Frontend (React + Vite)
```bash
cd frontend
cp .env.example .env
# Default VITE_API_BASE_URL=/api proxies to http://127.0.0.1:8000 in vite.config.js

npm install
npm run dev
# Opens http://localhost:5173
```

---

## 4. API Summary (12 Modules under `/api`)

| Prefix | Module | Key Endpoints |
| --- | --- | --- |
| `/health` | Health | `GET /health` *(verifies live PostgreSQL connectivity)* |
| `/api/auth` | Authentication | `POST /register`, `/login`, `/logout`, `/refresh`, `/forgot-password`, `/reset-password`, `GET /me` |
| `/api/mfa` | MFA & Step-Up | `GET /status`, `POST /setup`, `/verify-setup`, `/verify-login`, `/step-up`, `/disable` |
| `/api/iam` | IAM / RBAC | `GET/POST/PATCH/DELETE /roles`, `GET/POST /permissions`, `POST/DELETE /roles/{id}/permissions` |
| `/api/policies` | Dynamic Policies | `GET/POST/PATCH/DELETE /policies` |
| `/api/resources` | Protected Resources | `GET /resources`, `GET /resources/{id}`, `GET/POST /resources/{id}/access` *(PEP-protected)* |
| `/api/access` | Central PDP | `POST /access/request`, `GET /access/requests` *(enriched + `search`, `decision`, `resource_id` filters)* |
| `/api/users` | User Management | `GET/POST /users`, `GET/PATCH/DELETE /users/{id}`, `GET/PATCH /users/me/profile`, `POST /users/{id}/activate`, `/deactivate`, `POST/DELETE /users/{id}/roles` |
| `/api/devices` | Device Trust | `POST /register`, `GET /`, `GET /{id}`, `POST /{id}/approve`, `/{id}/untrust`, `/{id}/revoke`, `/{id}/heartbeat`, `GET /internal/trust-lookup` |
| `/api/risk` | Risk Engine | `POST /evaluate`, `GET /stats`, `GET /assessments`, `GET /assessments/{id}`, `GET /alerts`, `POST /alerts/{id}/acknowledge` |
| `/api/analytics` | UBA | `GET/POST /activities`, `GET/POST /login-history`, `GET /anomalies`, `POST /anomalies/{id}/resolve`, `GET /users/{id}/profile`, `GET /trends` |
| `/api/security` | Security Monitoring | `POST /events/ingest`, `GET /events`, `GET /events/{id}`, `GET /alerts`, `POST /alerts/{id}/acknowledge`, `POST /alerts/{id}/resolve`, `GET /audit-logs` *(read-only)* |
| `/api/dashboard` | Main Dashboard | `GET /stats` |

---

## 5. Verification & Testing Summary

### Automated Test & Lint Suites
- **Backend (`pytest -q` & `ruff check`):** **56/56 tests passing** across **14 test suites** (`test_health`, `test_auth`, `test_mfa`, `test_iam`, `test_users`, `test_devices`, `test_risk`, `test_analytics`, `test_security_monitoring`, `test_policy_engine`, `test_integration_e2e`, `test_e2e_zerotrust_flows`, `test_security_owasp`, and `test_phase02_stabilization` including strict foreign-key enforcement), with **0 Ruff lint issues**.
- **Frontend (`oxlint`, `vitest run`, `vite build`):** **0 Oxlint warnings/errors** across 129 files, **9/9 Vitest suites (32/32 tests passing)**, and clean **Vite production build** (3,010 modules).
- **Docker + PostgreSQL 16 Cold-Start & Restart Verification:** Verified `docker compose down -v && docker compose up --build -d` cleanly executes Alembic `0001 → 0002 → 0003` on empty PostgreSQL 16, forwards `X-Device-Id` and `X-Forwarded-For` through Nginx without FK or CORS errors, passes `seed_demo.py` idempotency, and returns all 3 containers healthy after `docker compose restart`.

### Live End-to-End Zero Trust Scenarios Verified on Docker + PostgreSQL
1. **Identity, MFA, Password Reset & IAM:** Self-registration → login with `X-Device-Id` (`sessions.device_id` FK verified) → `/api/auth/me` session hydration → TOTP setup + replay-guard rejection (`401 OTP_ALREADY_USED`) + fresh OTP login → forgot/reset password (`demo_reset_token` → `reset_token`) → IAM role & `permission_ids` persistence.
2. **Scenario A (`ALLOW`):** Finance user on an Admin-approved `TRUSTED` device requests **Finance Management Portal** → PDP returns `200 ALLOW` (`risk_score=25`) → `/api/resources/{id}/access` opens → enriched entry verified in `/api/access/requests` with `search`, `decision`, and `resource_id` filters.
3. **Scenario B (`STEP_UP_MFA`):** Medium-risk Finance Portal request (unseen subnet, `risk_score=45`) → PDP returns `200 STEP_UP_MFA` → fresh `otp_code` submitted to `/api/mfa/step-up` → `step_up_token` re-submitted to `/api/access/request` → PDP re-evaluates to `200 ALLOW` (`step_up_verified=true`).
4. **Scenario C (`DENY` – Unauthorized Role):** Same authenticated Finance user on a `TRUSTED` device requests **HR Management Portal** → PDP returns `403 DENY` (`Missing required IAM permission`) → logged in Security Events.
5. **Scenario D (`DENY` – Revoked Device & Tamper Resistance):** Admin revokes device (`REVOKED`) → Finance Portal request returns `403 DENY` + Security Alert visible on Monitoring & Dashboard; client-tampered payloads injecting `risk_score: 0` or `trust_status: "TRUSTED"` are rejected with `HTTP 422`.
6. **Scenario E (Brute-Force & UBA Anomaly):** 7 repeated failed logins trigger `HTTP 429` lockout, populate UBA `login_history`, raise `REPEATED_FAILED_LOGINS` anomaly + alert, and trigger the `+20` point `repeated_failed_logins` factor in Risk Assessment (`score=80`, `HIGH` / `DENY`).

---

## 6. Honest Prototype Scope & Known Limitations

- **Browser Metadata vs. Simulated Endpoint Posture (`is_simulated: true`):** Web browsers cannot natively inspect OS disk encryption (BitLocker/FileVault), EDR/antivirus agents, TPM attestation, or host firewalls without a native endpoint agent. ZeroTrust collects real HTTP/browser context (`X-Device-Id`, `User-Agent`, OS/browser hints, IP) and flags simulated endpoint posture checks explicitly with `is_simulated: true` in API responses and UI badges.
- **IP-Based Approximate Location:** Location anomalies are evaluated using IP subnet-change heuristics (`/24` IPv4 / `/64` IPv6 comparisons against historical logins/devices) rather than commercial GeoIP databases or GPS telemetry.
- **Deterministic Rule-Based Risk & UBA (Not Trained ML):** Both the 0–100 Risk Assessment Engine (`rule_based_prototype_v1`, 6 weighted factors) and User Behaviour Analytics (`rule_based_uba_v1`, 6 deterministic rules) use transparent, auditable rules rather than trained machine learning models.
- **Dev-Mode Password Reset & In-Memory Rate Limiter:** No external SMTP server is wired; `demo_reset_token` is returned only when `APP_ENV=development` and `DEBUG=true` (suppressed when `DEBUG=false` or in production). Auth/MFA rate limiting uses a process-local sliding window suitable for single-instance deployment (Redis would be used for multi-replica production scaling).
