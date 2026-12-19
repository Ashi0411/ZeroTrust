# ZeroTrust – Technology Stack

## 1. Frontend

**React.js**

Purpose:
- Build the user interface.
- Display the security dashboard.
- Manage user interactions.
- Communicate with the backend API.

Additional libraries:
- React Router – Page navigation.
- Axios – API communication.
- Recharts – Security analytics and charts.

## 2. Backend

**Python FastAPI**

Purpose:
- Handle API requests.
- Implement authentication and authorization.
- Evaluate access policies.
- Calculate risk scores.
- Manage security events.

Additional libraries:
- SQLAlchemy – Database operations.
- Pydantic – Data validation.
- PyJWT – JWT authentication.
- Argon2-cffi – Password hashing.
- PyOTP – TOTP-based MFA.

## 3. Database

**PostgreSQL**

Purpose:
- Store user accounts and roles.
- Store device information.
- Manage access policies.
- Record access requests.
- Store risk assessments and security events.

**Alembic** will manage database schema migrations.

## 4. Security Technologies

- JWT – Secure authentication tokens.
- Argon2id – Password hashing.
- TOTP – Multi-factor authentication.
- RBAC – Role-Based Access Control.
- ABAC – Attribute-Based Access Control.
- HTTPS – Secure communication.
- Rate Limiting – Reduce brute-force attacks.
- Audit Logging – Track security-related activities.

## 5. Development Tools

| Tool | Purpose |
|---|---|
| Visual Studio Code | Code development |
| Git | Version control |
| GitHub | Source code collaboration |
| Docker | Application containerization |
| Postman | API testing |
| Pytest | Backend testing |
| OWASP ZAP | Security testing |

## 6. Architecture Approach

We will use a **Modular Monolithic Architecture**.

The backend will be developed as one application with separate modules for authentication, IAM, device trust, policy evaluation, risk assessment and monitoring.

This approach makes the project easier to develop, test and maintain while allowing future expansion.

## 7. Technology Selection Summary

The selected technologies provide a flexible foundation for developing a secure, scalable and maintainable Zero Trust Security Platform.