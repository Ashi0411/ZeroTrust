# ZeroTrust – Backend API Reference (`feature/auth-iam`)

Base URL (local dev): `http://127.0.0.1:8000`  
OpenAPI interactive docs: `GET /docs` | Raw schema: `GET /openapi.json`

---

## Standard Conventions

### Headers
- `Authorization: Bearer <access_token>` — required on all authenticated endpoints.
- `X-Device-Id: <uuid>` — optional browser device UUID sent on `/api/auth/login`, `/api/access/request`, and `/api/resources/{id}/access`.
- `X-Step-Up-Token: <step_up_token>` — optional Step-Up MFA proof on `/api/access/request` and `/api/resources/{id}/access`.
- `X-Request-Id` — echoed/generated on every response for log correlation.

### Standard Error Envelope
```json
{
  "error": {
    "code": "ACCESS_DENIED",
    "message": "Access denied by Zero Trust policy.",
    "details": {},
    "request_id": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

### Standard Paginated Envelope
```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "page_size": 20,
  "total_pages": 0
}
```

---

## 1. Health

### `GET /health`
- **Auth:** Public
- **200 OK:**
```json
{
  "status": "ok",
  "database": "connected",
  "app": "ZeroTrust API",
  "environment": "development"
}
```
- **503 Service Unavailable:** Returned with `"status": "degraded", "database": "unavailable"` if DB ping fails.

---

## 2. Authentication (`/api/auth`)

| Method | Endpoint | Auth | Status Codes |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public (rate-limited) | `201`, `409`, `422`, `429` |
| `POST` | `/api/auth/login` | Public (rate-limited) | `200`, `401`, `403`, `429` |
| `POST` | `/api/auth/refresh` | Refresh token | `200`, `401`, `403` |
| `POST` | `/api/auth/logout` | Bearer JWT | `200`, `401` |
| `GET` | `/api/auth/me` | Bearer JWT | `200`, `401`, `403` |
| `POST` | `/api/auth/forgot-password` | Public (rate-limited) | `200`, `429` |
| `POST` | `/api/auth/reset-password` | Reset token | `200`, `401`, `422` |

### `POST /api/auth/register`
**Request:**
```json
{
  "email": "alice@abctech.com",
  "password": "ZeroTrust!2026User",
  "full_name": "Alice Fernando",
  "department": "Finance"
}
```
**201 Created:**
```json
{
  "message": "Account registered successfully.",
  "user": {
    "id": "uuid",
    "email": "alice@abctech.com",
    "full_name": "Alice Fernando",
    "department": "Finance",
    "status": "ACTIVE",
    "mfa_enabled": false,
    "roles": ["Employee"],
    "last_login_at": null,
    "created_at": "2026-12-25T10:00:00Z"
  }
}
```

### `POST /api/auth/login`
**Request:**
```json
{
  "email": "alice@abctech.com",
  "password": "ZeroTrust!2026User",
  "device_id": "optional-uuid"
}
```
**200 OK (MFA disabled):**
```json
{
  "mfa_required": false,
  "token_type": "bearer",
  "access_token": "eyJ...",
  "refresh_token": "opaque-refresh-token",
  "expires_in": 900,
  "mfa_token": null,
  "user": { "...": "..." },
  "message": null
}
```
**200 OK (MFA enabled):**
```json
{
  "mfa_required": true,
  "token_type": "mfa_pending",
  "access_token": null,
  "refresh_token": null,
  "expires_in": 300,
  "mfa_token": "eyJ...",
  "user": null,
  "message": "Multi-factor authentication verification required."
}
```

---

## 3. MFA & Step-Up MFA (`/api/mfa`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/mfa/setup` | Bearer JWT | Generates encrypted TOTP secret and returns `otpauth://` `provisioning_uri`. |
| `POST` | `/api/mfa/verify-setup` | Bearer JWT | Verifies 6-digit `otp_code`, enables MFA, returns 8 single-use `recovery_codes`. |
| `POST` | `/api/mfa/verify-login` | `mfa_token` | Exchanges `mfa_token` + (`otp_code` or `recovery_code`) for full session tokens (`mfa_verified: true`). |
| `POST` | `/api/mfa/step-up` | Bearer JWT | Verifies fresh `otp_code` (+ optional `access_request_id`) and returns `step_up_token`. |
| `POST` | `/api/mfa/disable` | Bearer JWT | Disables MFA after verifying `password` + (`otp_code` or `recovery_code`). |
| `GET` | `/api/mfa/status` | Bearer JWT | Returns `mfa_enabled`, `method_type`, `verified_at`, `last_used_at`, `remaining_recovery_codes`. |

### `POST /api/mfa/step-up`
**Request:**
```json
{
  "otp_code": "123456",
  "access_request_id": "uuid-from-pdp-step-up-response"
}
```
**200 OK:**
```json
{
  "step_up_token": "eyJ...",
  "token_type": "step_up_mfa",
  "expires_in": 300,
  "access_request_id": "uuid-from-pdp-step-up-response",
  "message": "Step-up MFA verified. Re-submit your access request with step_up_token."
}
```

---

## 4. IAM / RBAC (`/api/iam`)

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/iam/roles` | `iam:read` | List all roles with assigned permissions. |
| `POST` | `/api/iam/roles` | `iam:manage` | Create a custom role (`201`, `409` duplicate). |
| `PATCH` | `/api/iam/roles/{role_id}` | `iam:manage` | Update role (system roles cannot be renamed; escalation blocked `403`). |
| `DELETE` | `/api/iam/roles/{role_id}` | `iam:manage` | Delete custom role (system roles protected `400`). |
| `GET` | `/api/iam/permissions` | `iam:read` | List all permissions. |
| `POST` | `/api/iam/permissions` | `iam:manage` | Create a granular permission (`201`, `409` duplicate). |
| `POST` | `/api/iam/roles/{role_id}/permissions` | `iam:manage` | Assign `permission_ids` to role (escalation blocked `403`). |
| `DELETE` | `/api/iam/roles/{role_id}/permissions/{permission_id}` | `iam:manage` | Remove permission from role. |

---

## 5. Dynamic Access Policies (`/api/policies`)

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/policies` | `policies:read` | List all access policies ordered by priority. |
| `POST` | `/api/policies` | `policies:manage` | Create RBAC + ABAC policy (emits `POLICY_CREATED` audit log). |
| `PATCH` | `/api/policies/{policy_id}` | `policies:manage` | Update policy (emits `POLICY_UPDATED` audit log). |
| `DELETE` | `/api/policies/{policy_id}` | `policies:manage` | Delete policy (emits `POLICY_DELETED` audit log). |

---

## 6. Protected Resources (`/api/resources`)

| Method | Endpoint | Auth / Enforcement | Description |
| --- | --- | --- | --- |
| `GET` | `/api/resources` | Bearer JWT | List active ABC Technologies portals. |
| `GET` | `/api/resources/{resource_id}` | Bearer JWT | Get resource metadata. |
| `GET` / `POST` | `/api/resources/{resource_id}/access` | **PEP (`enforce_resource_access`)** | Invokes PDP; returns portal payload on `ALLOW` (`200`), or `403 STEP_UP_MFA_REQUIRED` / `403 ACCESS_DENIED`. |

---

## 7. Central PDP Access Decisions (`/api/access`)

### `POST /api/access/request`
- **Auth:** Bearer JWT
- **Tamper Resistance:** Rejects any unknown fields (`risk_score`, `trust_status`, `decision`) with `422 VALIDATION_ERROR`.
- **Request:**
```json
{
  "resource_id": "uuid",
  "device_id": "optional-uuid",
  "step_up_token": "optional-step-up-jwt"
}
```
- **Responses:**
  - `200 OK` when `decision` is `"ALLOW"` or `"STEP_UP_MFA"`.
  - `403 Forbidden` when `decision` is `"DENY"`.
```json
{
  "access_request_id": "uuid",
  "resource_id": "uuid",
  "resource_code": "internal-documents",
  "resource_name": "Internal Confidential Documents",
  "decision": "STEP_UP_MFA",
  "risk_score": 35,
  "risk_level": "MEDIUM",
  "device_trust_status": "PENDING",
  "step_up_verified": false,
  "reasons": [
    "Device trust status (PENDING) requires verification.",
    "Medium contextual risk requires Step-Up MFA verification."
  ],
  "evaluated_policy_ids": [],
  "created_at": "2026-12-25T10:15:00Z"
}
```

### `GET /api/access/requests?page=1&page_size=20`
- **Auth:** Bearer JWT (`Admin` / `Security Analyst` see all requests; other roles see only their own).
- **200 OK:** Standard `PaginatedResponse[AccessRequestHistoryItem]`.
