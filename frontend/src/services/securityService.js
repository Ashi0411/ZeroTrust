/**
 * Live Security Monitoring, Unified Alerts, and Read-Only Audit Logs API service
 * (`/api/security` + `/api/dashboard/stats` trends).
 *
 * Connected directly to Prompt 05 FastAPI endpoints via centralized Axios (`./api`).
 * Audit logs are strictly read-only — no edit or delete methods exist.
 */

import api from './api'

export async function listSecurityEvents({
  eventType = '',
  severity = '',
  decision = '',
  userId = '',
  search = '',
  fromDate = '',
  toDate = '',
  page = 1,
  pageSize = 10,
} = {}) {
  const params = {
    page,
    page_size: pageSize,
  }
  if (eventType.trim()) params.event_type = eventType.trim()
  if (severity && severity !== 'all') params.severity = severity
  if (decision && decision !== 'all') params.decision = decision
  if (userId) params.user_id = userId
  if (search.trim()) params.search = search.trim()
  if (fromDate) params.from_date = fromDate
  if (toDate) params.to_date = toDate

  const response = await api.get('/security/events', { params })
  return response.data
}

export async function getSecurityEventById(eventId) {
  const response = await api.get(`/security/events/${encodeURIComponent(eventId)}`)
  return response.data
}

export async function getEventSeverityCounts() {
  const [allRes, criticalRes, highRes, mediumRes, lowRes] = await Promise.all([
    api.get('/security/events', { params: { page: 1, page_size: 1 } }),
    api.get('/security/events', { params: { severity: 'CRITICAL', page: 1, page_size: 1 } }),
    api.get('/security/events', { params: { severity: 'HIGH', page: 1, page_size: 1 } }),
    api.get('/security/events', { params: { severity: 'MEDIUM', page: 1, page_size: 1 } }),
    api.get('/security/events', { params: { severity: 'LOW', page: 1, page_size: 1 } }),
  ])

  return {
    total: allRes.data.total ?? 0,
    CRITICAL: criticalRes.data.total ?? 0,
    HIGH: highRes.data.total ?? 0,
    MEDIUM: mediumRes.data.total ?? 0,
    LOW: lowRes.data.total ?? 0,
  }
}

export async function getAlertStatusCounts() {
  const [allRes, openRes, ackRes, resolvedRes] = await Promise.all([
    api.get('/security/alerts', { params: { page: 1, page_size: 1 } }),
    api.get('/security/alerts', { params: { status: 'OPEN', page: 1, page_size: 1 } }),
    api.get('/security/alerts', { params: { status: 'ACKNOWLEDGED', page: 1, page_size: 1 } }),
    api.get('/security/alerts', { params: { status: 'RESOLVED', page: 1, page_size: 1 } }),
  ])

  return {
    total: allRes.data.total ?? 0,
    OPEN: openRes.data.total ?? 0,
    ACKNOWLEDGED: ackRes.data.total ?? 0,
    RESOLVED: resolvedRes.data.total ?? 0,
  }
}

export async function listSecurityAlerts({
  source = '',
  severity = '',
  status = '',
  search = '',
  page = 1,
  pageSize = 10,
} = {}) {
  const params = {
    page,
    page_size: pageSize,
  }
  if (source && source !== 'all') params.source = source
  if (severity && severity !== 'all') params.severity = severity
  if (status && status !== 'all') params.status = status
  if (search.trim()) params.search = search.trim()

  const response = await api.get('/security/alerts', { params })
  return response.data
}

export async function acknowledgeSecurityAlert(alertId, note = '') {
  const payload = note.trim() ? { note: note.trim() } : {}
  const response = await api.post(
    `/security/alerts/${encodeURIComponent(alertId)}/acknowledge`,
    payload,
  )
  return response.data
}

export async function resolveSecurityAlert(alertId, note = '') {
  const payload = note.trim() ? { note: note.trim() } : {}
  const response = await api.post(
    `/security/alerts/${encodeURIComponent(alertId)}/resolve`,
    payload,
  )
  return response.data
}

export async function listAuditLogs({
  actorUserId = '',
  action = '',
  targetType = '',
  search = '',
  fromDate = '',
  toDate = '',
  page = 1,
  pageSize = 20,
} = {}) {
  const params = {
    page,
    page_size: pageSize,
  }
  if (actorUserId) params.actor_user_id = actorUserId
  if (action.trim()) params.action = action.trim()
  if (targetType.trim()) params.target_type = targetType.trim()
  if (search.trim()) params.search = search.trim()
  if (fromDate) params.from_date = fromDate
  if (toDate) params.to_date = toDate

  const response = await api.get('/security/audit-logs', { params })
  return response.data
}

export async function getMonitoringTrends() {
  const response = await api.get('/dashboard/stats')
  return response.data
}
