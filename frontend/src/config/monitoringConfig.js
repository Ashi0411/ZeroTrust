/**
 * Static UI metadata for Security Monitoring (`/api/security`) and Audit Logs.
 * Canonical enums match `backend/app/core/enums.py`.
 */

export const SEVERITY_LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']

export const SEVERITY_RANK = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
}

export const ALERT_SOURCES = ['RISK', 'UBA', 'PDP', 'AUTH']

export const ALERT_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED']

export const ACCESS_DECISIONS = ['ALLOW', 'STEP_UP_MFA', 'DENY']

export const MONITORING_WINDOWS = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
]

export const SOURCE_LABELS = {
  RISK: 'Risk Engine',
  UBA: 'Behaviour Analytics',
  PDP: 'Policy Engine (PDP)',
  AUTH: 'Authentication',
}

export const SOURCE_COLORS = {
  RISK: '#fb7185',
  UBA: '#a78bfa',
  PDP: '#22d3ee',
  AUTH: '#fbbf24',
}

export function formatMonitoringTimestamp(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
}

export function formatEventTypeLabel(eventType) {
  if (!eventType) return 'Unknown'
  return eventType.replaceAll('_', ' ')
}
