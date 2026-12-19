# ZeroTrust – System Architecture

## 1. Architecture Overview

ZeroTrust follows a modular monolithic architecture with clearly separated functional components.

The system uses a React.js frontend, Python FastAPI backend, and PostgreSQL database.

The architecture is designed to support secure authentication, continuous verification, dynamic access decisions, and centralized security monitoring.

## 2. Architecture Layers

### 2.1 Presentation Layer
Technology: React.js

Responsibilities:
- User authentication interfaces
- Employee dashboard
- Administrator dashboard
- Device management
- Access request interfaces
- Security monitoring visualizations

### 2.2 API Layer
Technology: FastAPI

Responsibilities:
- Handle frontend API requests
- Validate incoming data
- Apply authentication middleware
- Enforce API authorization
- Communicate with backend services

### 2.3 Authentication and Identity Layer

Responsibilities:
- User registration and login
- Password verification
- Multi-Factor Authentication
- JWT-based authentication
- Role and permission management
- Session management

### 2.4 Device Trust Layer

Responsibilities:
- Device registration
- Device approval
- Device trust status management
- Device revocation
- Device activity tracking

### 2.5 Policy Decision Layer

The policy decision mechanism consists of:

**Policy Engine:**
Evaluates access policies based on user identity, role, device status, resource sensitivity, and contextual information.

**Policy Decision Point (PDP):**
Determines whether an access request should be allowed, denied, or require additional verification.

**Policy Enforcement Point (PEP):**
Enforces the decision returned by the PDP before allowing access to protected resources.

### 2.6 Risk Assessment Layer

Responsibilities:
- Calculate contextual risk scores
- Identify suspicious login attempts
- Detect unusual access patterns
- Evaluate device trust signals
- Generate risk-based access recommendations

### 2.7 Monitoring Layer

Responsibilities:
- Record authentication events
- Track access requests
- Generate security alerts
- Maintain audit logs
- Provide security analytics

### 2.8 Data Layer

Technology: PostgreSQL

Responsibilities:
- Store user identities
- Store roles and permissions
- Store registered devices
- Store access policies
- Store access request history
- Store risk assessments
- Store security events

## 3. Zero Trust Access Workflow

1. Employee submits an authentication request.
2. Authentication service verifies the credentials.
3. MFA verification is performed when required.
4. User identity and session are validated.
5. Device trust information is checked.
6. Employee requests access to a protected resource.
7. Policy Engine evaluates applicable security policies.
8. Risk Assessment Engine calculates the contextual risk score.
9. PDP makes the final access decision.
10. PEP enforces the decision.
11. Security events are recorded.
12. Continuous verification is performed during subsequent sensitive requests.

## 4. Policy Decision Outcomes

The system supports three main outcomes:

- ALLOW: Access is granted if all mandatory policies pass.
- DENY: Access is rejected when security requirements fail or risk is high.
- STEP_UP_MFA: Additional authentication is required before access can be considered again.

## 5. Security Architecture Principles

- Never Trust, Always Verify
- Least Privilege Access
- Continuous Verification
- Explicit Authentication
- Device Trust Validation
- Risk-Based Access Control
- Centralized Security Monitoring
- Secure Communication

## 6. Architecture Design Approach

The initial implementation uses a modular monolithic backend.

Each security component is implemented as an independent module with clear responsibilities and interfaces.

This approach simplifies development and testing while allowing future migration to a distributed architecture if required.

## 7. Future Scalability

Potential future improvements include:

- Dedicated microservices
- Cloud-based identity integration
- Advanced machine learning anomaly detection
- Endpoint security agent integration
- Centralized SIEM integration