# ZeroTrust – Enterprise Zero Trust Security Platform

A full-stack university cybersecurity project implementing the **Zero Trust Security Model ("Never Trust, Always Verify")** for the simulated enterprise **ABC Technologies**.

> **Architecture:** Modular Monolith — **FastAPI** (Python 3.12+/3.13) + **PostgreSQL 16** (SQLAlchemy 2.0 + Alembic) + **React 19 / Vite 8 / Tailwind CSS v4 / Recharts 3**.

---

## 1. Architecture & Team Branch Ownership

Both development branches collaborate on one shared FastAPI backend, one Shared `User` model (`users`), and one linear Alembic migration chain (see [INTEGRATION_CONTRACT.md](docs/architecture/INTEGRATION_CONTRACT.md) and [PROJECT_OVERVIEW.md](docs/architecture/PROJECT_OVERVIEW.md)):

| Branch | Owner | Modules & API Prefixes |
| --- | --- | --- |
| `feature/auth-iam` | Minal | Backend foundation & PostgreSQL setup (`/health`), Auth & Self-Registration (`/api/auth`), MFA & Step-Up MFA (`/api/mfa`), IAM/RBAC (`/api/iam`), Protected Resources (`/api/resources`), Dynamic Policies (`/api/policies`), Central PDP/PEP (`/api/access`) |
| `feature/risk-device` | Ashinshana | Admin User Management (`/api/users`), Device Trust Management (`/api/devices`), Risk Assessment Engine (`/api/risk`), User Behaviour Analytics (`/api/analytics`), Security Monitoring, Unified Alerts & Append-Only Audit Logs (`/api/security`), Main Dashboard Stats (`/api/dashboard`), **Complete React + Vite Frontend (`frontend/`)** |

### Seeded IAM Roles
- **`Admin`** — Full system, IAM, policy, user, device, and SOC administration
- **`Security Analyst`** — SOC triage across Devices, Risk, UBA, Security Events, Alerts, and Audit Logs
- **`Manager`** — User directory visibility, Command Center summary, and departmental portals
- **`Employee`** — Self-service profile, MFA setup, device enrollment, protected resources, and personal access history

---

## 2. Quick Start with Docker Compose (Full Stack)

Run PostgreSQL 16, FastAPI (with automatic `alembic upgrade head`), and the production React + Nginx frontend (proxying `/api/` → `backend:8000`):

```bash
# 1. Start the full stack (PostgreSQL + FastAPI + React/Nginx)
docker compose up --build

# 2. Access the services
# Frontend SPA : http://localhost:5173
# FastAPI Docs : http://localhost:8000/docs
# Health Check : http://localhost:8000/health
```

> **Environment Overrides:** Pass custom values for `POSTGRES_PASSWORD`, `JWT_SECRET_KEY`, and `MFA_ENCRYPTION_KEY` via a root `.env` file before running outside local development. Never use default dev secrets in production.

---

## 3. Local Development Setup

### Backend (FastAPI + PostgreSQL + Alembic)
```bash
cd backend
cp .env.example .env
# Edit backend/.env with your PostgreSQL URL and strong random JWT_SECRET_KEY / MFA_ENCRYPTION_KEY

python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt

# Start PostgreSQL only (if not installed locally)
docker compose up -d postgres

# Apply all Alembic migrations (0001 -> 0002 -> 0003)
alembic upgrade head

# Run FastAPI dev server on http://127.0.0.1:8000
uvicorn app.main:app --reload --port 8000
```

### Frontend (React + Vite)
```bash
cd frontend
cp .env.example .env
# Set VITE_USE_API=true once all Auth/IAM/PDP endpoints are running on FastAPI

npm install
npm run dev
# Opens http://localhost:5173 (Vite proxies /api -> http://127.0.0.1:8000)
```

---

## 4. API Summary (`/api`)

| Prefix | Ownership | Key Endpoints |
| --- | --- | --- |
| `/health` | Shared | `GET /health` |
| `/api/auth` | `feature/auth-iam` | `POST /register`, `/login`, `/logout`, `/refresh`, `/forgot-password`, `/reset-password`, `GET /me` |
| `/api/mfa` | `feature/auth-iam` | `GET /status`, `POST /setup`, `/verify-setup`, `/verify-login`, `/step-up`, `/disable` |
| `/api/iam` | `feature/auth-iam` | `GET/POST/PATCH/DELETE /roles`, `GET /permissions`, `POST/DELETE /roles/{id}/permissions` |
| `/api/policies` | `feature/auth-iam` | `GET/POST/PATCH/DELETE /policies` |
| `/api/resources` | `feature/auth-iam` | `GET /resources`, `GET /resources/{id}`, `GET/POST /resources/{id}/access` |
| `/api/access` | `feature/auth-iam` | `POST /access/request`, `GET /access/requests` |
| `/api/users` | `feature/risk-device` | `GET/POST /users`, `GET/PATCH/DELETE /users/{id}`, `GET/PATCH /users/me/profile`, `POST /users/{id}/activate`, `/deactivate`, `POST/DELETE /users/{id}/roles` |
| `/api/devices` | `feature/risk-device` | `POST /register`, `GET /`, `GET /{id}`, `POST /{id}/approve`, `/{id}/untrust`, `/{id}/revoke`, `/{id}/heartbeat`, `GET /internal/trust-lookup` |
| `/api/risk` | `feature/risk-device` | `POST /evaluate`, `GET /stats`, `GET /assessments`, `GET /assessments/{id}`, `GET /alerts`, `POST /alerts/{id}/acknowledge` |
| `/api/analytics` | `feature/risk-device` | `GET/POST /activities`, `GET/POST /login-history`, `GET /anomalies`, `POST /anomalies/{id}/resolve`, `GET /users/{id}/profile`, `GET /trends` |
| `/api/security` | `feature/risk-device` | `POST /events/ingest`, `GET /events`, `GET /events/{id}`, `GET /alerts`, `POST /alerts/{id}/acknowledge`, `POST /alerts/{id}/resolve`, `GET /audit-logs` *(read-only)* |
| `/api/dashboard` | `feature/risk-device` | `GET /stats` |

---

## 5. Verification & Testing Summary

### Backend
```bash
cd backend
ruff check .
pytest tests -v
```
- **Ruff Lint**: 0 issues across `backend/`.
- **Pytest Suite**: **24/24 tests passing** across 7 test modules (`test_health`, `test_users`, `test_devices`, `test_risk`, `test_analytics`, `test_security_monitoring`, and `test_e2e_zerotrust_flows`).
- **Alembic Migrations**: Linear chain `0001_initial_auth_iam_foundation` → `0002_device_trust_risk_and_alerts` → `0003_uba_and_audit_logs` creating all 20 canonical tables cleanly.

### Frontend
```bash
cd frontend
npm run lint    # oxlint
npm test        # vitest run
npm run build   # vite build
```
- **Oxlint**: 0 warnings, 0 errors across 131 source files.
- **Vitest**: **9/9 test files, 32/32 tests passing** (including Axios interceptors, Auth/MFA/IAM, Users, Devices, Risk, UBA, Security Monitoring, Policy CRUD, Dashboard, and End-to-End `ALLOW`/`STEP_UP_MFA`/`DENY` flows).
- **Vite Production Build**: Builds cleanly to `frontend/dist/`.

---

## 6. ABC Technologies Presentation Demo Flow

1. **Allow Flow (`ALLOW`)**: Sign in with an active user on an Admin-approved `TRUSTED` device → open **Protected Resources** (`/resources`) → request **Project Management Portal** → PDP returns `ALLOW` and opens the portal workspace with risk & decision summary.
2. **Step-Up MFA Flow (`STEP_UP_MFA`)**: Request **Finance Management Portal** (`HIGH` sensitivity) → PDP returns `STEP_UP_MFA` → `StepUpMfaModal` opens → enter 6-digit TOTP code to obtain `step_up_token` → request is re-evaluated by the PDP and transitions to `ALLOW` (logged in `/access-requests`).
3. **Deny + SOC Alert Flow (`DENY`)**: Revoke a device under **Device Management** (`/devices`) or request **Internal Confidential Documents** without authorization / under burst failed logins → PDP returns `DENY` (cannot be bypassed by Step-Up MFA) → unified `RISK`/`PDP`/`UBA` alerts immediately appear in Topbar Notifications, **Security Alerts** (`/monitoring/alerts`), and **Main Dashboard** (`/`) → Analyst acknowledges and resolves the alert → verify immutable entries in **Audit Logs** (`/logs`).

---

## 7. Honest Known Limitations

- **Simulated Endpoint Security Posture (`is_simulated: true`)**: Browser web apps cannot natively read OS disk encryption, EDR/antivirus agent status, TPM attestation, or host firewall configuration. ZeroTrust records genuine HTTP/browser metadata (`X-Device-Id`, `User-Agent`, OS/browser hint, IP) and marks simulated endpoint posture checks explicitly with `is_simulated: true` in both backend JSON responses and UI badges.
- **Rule-Based Risk Scoring & UBA (No ML Claims)**: Risk scoring (0–100 across 6 documented weights) and UBA anomaly detection (`rule_based_uba_v1` across 6 deterministic rules) are transparent rule engines rather than trained machine learning models.
- **Development-Mode Password Reset Delivery**: Forgot/reset password uses a simulated dev-mode delivery mechanism rather than an external production SMTP gateway.
- **Checkpoint 4 Branch Integration**: On `feature/risk-device`, Minal's `/api/auth`, `/api/mfa`, `/api/iam`, `/api/policies`, `/api/resources`, and `/api/access` routers are currently Checkpoint 3 skeletons until `feature/auth-iam` merges to `main` at Checkpoint 4. The frontend already implements every contract and switches seamlessly when `VITE_USE_API=true`.
