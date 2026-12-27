/**
 * Isolated fallback mock datasets for Auth, MFA, and IAM UI preview.
 *
 * Used ONLY when `VITE_USE_API` is `false` (while Minal's `feature/auth-iam`
 * backend endpoints are pending merge). When `VITE_USE_API=true`, all services
 * talk directly to FastAPI under `/api/auth`, `/api/mfa`, and `/api/iam`.
 */

export const fallbackPermissions = [
  { id: 'perm-hr', code: 'resource:hr:access', resource_type: 'resource', action: 'access', description: 'Access ABC Technologies HR Management Portal' },
  { id: 'perm-finance', code: 'resource:finance:access', resource_type: 'resource', action: 'access', description: 'Access ABC Technologies Finance Management Portal' },
  { id: 'perm-it-admin', code: 'resource:it_admin:access', resource_type: 'resource', action: 'access', description: 'Access IT Administration Portal' },
  { id: 'perm-docs', code: 'resource:confidential_docs:access', resource_type: 'resource', action: 'access', description: 'Access Internal Confidential Documents' },
  { id: 'perm-projects', code: 'resource:projects:access', resource_type: 'resource', action: 'access', description: 'Access Project Management Portal' },
  { id: 'perm-users', code: 'users:manage', resource_type: 'user', action: 'manage', description: 'Create, update, deactivate users and assign roles' },
  { id: 'perm-devices', code: 'devices:manage', resource_type: 'device', action: 'manage', description: 'Approve, mark untrusted, or revoke registered devices' },
  { id: 'perm-risk', code: 'risk:view', resource_type: 'risk', action: 'read', description: 'Inspect risk assessments, scoring stats, and risk alerts' },
  { id: 'perm-uba', code: 'analytics:view', resource_type: 'analytics', action: 'read', description: 'Inspect UBA login history, baselines, and anomalies' },
  { id: 'perm-security', code: 'security:manage', resource_type: 'security', action: 'manage', description: 'Investigate security events, alerts, and audit logs' },
  { id: 'perm-policies', code: 'policies:manage', resource_type: 'policy', action: 'manage', description: 'Create and edit dynamic Zero Trust PDP policies' },
  { id: 'perm-iam', code: 'iam:manage', resource_type: 'iam', action: 'manage', description: 'Manage RBAC roles and permission assignments' },
]

export const fallbackRoles = [
  {
    id: 'role-admin',
    name: 'Admin',
    description: 'Full platform governance, IAM, policies, and SOC administration.',
    is_system: true,
    permission_ids: fallbackPermissions.map((p) => p.id),
  },
  {
    id: 'role-analyst',
    name: 'Security Analyst',
    description: 'SOC monitoring, device verification, risk evaluation, and UBA triage.',
    is_system: true,
    permission_ids: ['perm-devices', 'perm-risk', 'perm-uba', 'perm-security', 'perm-policies'],
  },
  {
    id: 'role-manager',
    name: 'Manager',
    description: 'Department oversight with access to HR, Finance, and Project portals.',
    is_system: true,
    permission_ids: ['perm-hr', 'perm-finance', 'perm-projects'],
  },
  {
    id: 'role-employee',
    name: 'Employee',
    description: 'Default least-privilege role assigned upon employee self-registration.',
    is_system: true,
    permission_ids: ['perm-hr', 'perm-projects'],
  },
]

export const fallbackMfaSetupPayload = {
  secret: 'JBSWY3DPEHPK3PXPZTRUST26',
  otpauth_uri:
    'otpauth://totp/ZeroTrust:soc.admin%40abctech.local?secret=JBSWY3DPEHPK3PXPZTRUST26&issuer=ZeroTrust',
  qr_code_data_url: null,
}

export const fallbackRecoveryCodes = [
  'ZT9A-4K2M',
  'ZT7P-8Q1X',
  'ZT3V-9N5B',
  'ZT6H-2W8C',
  'ZT1R-5L4D',
  'ZT8J-7Y3F',
  'ZT2M-6T9G',
  'ZT4C-3S1K',
]
