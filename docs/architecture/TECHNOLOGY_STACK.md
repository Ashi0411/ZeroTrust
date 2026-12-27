# ZeroTrust – Technology Stack

## 1. Frontend

**React 19 + Vite 8 + Tailwind CSS v4** (served in production via **Nginx 1.27** reverse proxy)

Purpose:
- Deliver 24 responsive, role-aware security console and employee resource portal views.
- Enforce protected routes and centralized JWT/refresh/`X-Device-Id`/`X-Step-Up-Token` handling.
- Render interactive security charts and real-time alert/event feeds.

Additional libraries & tooling:
- **React Router 7** – Client-side SPA routing and role-based route protection.
- **Axios** – Centralized HTTP client (`/api` prefix) with refresh rotation and 401/403 interceptors.
- **Recharts 3** – Security activity trends, risk distribution, device trust, UBA, and decision charts.
- **lucide-react** – Consistent UI iconography.
- **Oxlint & Vitest** – Fast static linting and automated unit/service tests.

## 2. Backend

**Python 3.12+/3.13 + FastAPI** (12 integrated API modules under `/api`)

Purpose:
- Implement Authentication, Self-Registration, TOTP MFA, Step-Up MFA, and RBAC IAM.
- Run the in-process Central Policy Decision Point (PDP) and Policy Enforcement Point (PEP).
- Manage Users, Device Trust, deterministic 0–100 Risk Assessment, rule-based UBA, Security Monitoring, Unified Alerts, Append-Only Audit Logs, and Dashboard aggregations.

Additional libraries & tooling:
- **SQLAlchemy 2.0 + psycopg 3** – Strongly typed ORM and PostgreSQL driver.
- **Pydantic v2 + pydantic-settings** – Strict request validation (`extra="forbid"`) and environment config.
- **Alembic** – Linear schema migration management (`0001` → `0002` → `0003`).
- **PyJWT** – Short-lived JWT access/refresh/MFA/step-up token issuance and type separation.
- **argon2-cffi** – Argon2id password hashing.
- **PyOTP + cryptography (Fernet)** – TOTP MFA generation, verification, and encrypted secret storage.
- **Pytest + httpx + Ruff** – Automated unit/integration/security tests and Python linting.

## 3. Database

**PostgreSQL 16** (20 canonical normalized tables)

Purpose:
- Store user identities, roles, permissions, sessions, MFA secrets, and recovery codes.
- Store registered devices, verification history, dynamic access policies, protected resources, and access request history.
- Store risk assessments, UBA activities, login history, anomalies, security events, unified security alerts, and immutable append-only audit logs.

## 4. Security Controls Implemented

- **JWT + Refresh Rotation** – Short-lived tokens with strict `type` separation and session revocation on logout/device revoke.
- **Argon2id** – Memory-hard password hashing with constant-time dummy verification for unknown emails.
- **TOTP MFA & Step-Up MFA** – Encrypted secrets, single-use hashed recovery codes, and 30-second OTP replay protection.
- **RBAC + Dynamic Policy Evaluation (PDP/PEP)** – Hard `DENY` overrides and fail-closed enforcement.
- **Tamper Resistance** – Pydantic `extra="forbid"` rejects client-injected `risk_score`, `trust_status`, or `decision` fields.
- **Rate Limiting & Account Lockout** – Sliding-window brute-force protection and temporary lockout after 5 failures.
- **Append-Only Audit Logging** – Read-only `/api/security/audit-logs` with no update or delete endpoints.

## 5. Containerization & Development Tools

| Tool | Purpose |
|---|---|
| Docker & Docker Compose | Full-stack deployment (`postgres` + `backend` + `frontend` Nginx SPA/proxy) |
| Git & GitHub | Branch-based collaboration (`feature/auth-iam`, `feature/risk-device`, `dev`, `main`) |
| Pytest & Vitest | Automated backend (56 tests) and frontend (32 tests) verification |
| Ruff & Oxlint | Automated static linting across backend and frontend |

## 6. Architecture Approach

ZeroTrust uses a **Modular Monolithic Architecture**: one FastAPI application with cleanly separated routers, services, and typed in-process integration protocols (`DeviceTrustServiceProtocol`, `RiskAssessmentServiceProtocol`, `AnalyticsServiceProtocol`, `SecurityMonitoringServiceProtocol`), paired with a single PostgreSQL 16 database and a React + Vite SPA.
