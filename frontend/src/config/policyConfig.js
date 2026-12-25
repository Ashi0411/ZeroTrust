/**
 * Static UI metadata for Zero Trust Dynamic Policies, ABC Technologies Protected
 * Resources, and PDP/PEP Access Requests (`/api/policies`, `/api/resources`, `/api/access`).
 */

export const SENSITIVITY_LEVELS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']

export const POLICY_DEVICE_TRUST_LEVELS = ['TRUSTED', 'PENDING', 'UNTRUSTED']

export const ACCESS_DECISIONS = ['ALLOW', 'STEP_UP_MFA', 'DENY']

export const CANONICAL_ROLES = ['Admin', 'Security Analyst', 'Manager', 'Employee']

export const SENSITIVITY_DESCRIPTIONS = {
  LOW: 'Standard internal collaboration portal',
  MEDIUM: 'Departmental operational data requiring verified session',
  HIGH: 'Regulated financial or sensitive business workflows',
  CRITICAL: 'Privileged administration or restricted confidential records',
}

export function formatHoursWindow(startHour, endHour) {
  if (startHour === null || startHour === undefined || endHour === null || endHour === undefined) {
    return '24/7 (Any hour)'
  }
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(startHour)}:00–${pad(endHour)}:00 UTC`
}

export function formatAccessTimestamp(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
}
