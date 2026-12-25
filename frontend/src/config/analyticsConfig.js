/**
 * Static UI metadata for User Behaviour Analytics (`/api/analytics`).
 * Mirrors deterministic rule-based UBA definitions in `analytics_service.py`
 * (`rule_based_uba_v1`). Never fabricates records or scores.
 */

export const ANOMALY_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']

export const TREND_WINDOWS = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
]

export const ACTIVITY_OUTCOMES = ['ALLOW', 'STEP_UP_MFA', 'DENY']

export const ANOMALY_TYPE_META = {
  REPEATED_FAILED_LOGINS: {
    label: 'Repeated Failed Logins',
    rule: '≥ 5 failed logins within 30 minutes',
  },
  UNUSUAL_LOGIN_TIME: {
    label: 'Unusual Login Time',
    rule: 'Login hour outside user baseline (or 07:00–19:00 UTC default)',
  },
  UNUSUAL_LOCATION: {
    label: 'Unusual Network / Location',
    rule: 'Login IP subnet unseen in prior successful logins',
  },
  MULTIPLE_DEVICE_USAGE: {
    label: 'Multiple Device Usage',
    rule: '≥ 3 distinct devices used within 60 minutes',
  },
  NEW_DEVICE_SENSITIVE_ACCESS: {
    label: 'New Device Sensitive Access',
    rule: 'HIGH/CRITICAL resource accessed from untrusted or < 24h device',
  },
  ABNORMAL_ACCESS_FREQUENCY: {
    label: 'Abnormal Access Frequency',
    rule: '≥ 10 resource activities within 10 minutes',
  },
}

export const ANOMALY_TYPES = Object.keys(ANOMALY_TYPE_META)

export function formatAnomalyType(type) {
  if (!type) return 'Unknown'
  return ANOMALY_TYPE_META[type]?.label ?? type.replaceAll('_', ' ')
}

export function getAnomalyRuleSummary(type) {
  return ANOMALY_TYPE_META[type]?.rule ?? 'Deterministic rule-based UBA check (rule_based_uba_v1)'
}

export function formatUtcTimestamp(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
}
