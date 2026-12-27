/**
 * Live User Behaviour Analytics (UBA) API service (`/api/analytics`).
 *
 * Connected directly to Prompt 05 FastAPI endpoints via centralized Axios (`./api`).
 * Never fabricates activity logs, login history, baselines, or anomaly records on
 * the client — all telemetry and deterministic rule evaluations come from PostgreSQL.
 */

import api from './api'

export async function getAnalyticsTrends({ window = '7d' } = {}) {
  const response = await api.get('/analytics/trends', {
    params: { window },
  })
  return response.data
}

export async function listAnomalies({
  userId = '',
  severity = '',
  anomalyType = '',
  resolved = null,
  search = '',
  page = 1,
  pageSize = 10,
} = {}) {
  const params = {
    page,
    page_size: pageSize,
  }
  if (userId) params.user_id = userId
  if (severity && severity !== 'all') params.severity = severity
  if (anomalyType && anomalyType !== 'all') params.anomaly_type = anomalyType
  if (typeof resolved === 'boolean') params.resolved = resolved
  if (search.trim()) params.search = search.trim()

  const response = await api.get('/analytics/anomalies', { params })
  return response.data
}

export async function resolveAnomaly(anomalyId) {
  const response = await api.post(`/analytics/anomalies/${encodeURIComponent(anomalyId)}/resolve`)
  return response.data
}

export async function listActivities({
  userId = '',
  action = '',
  resourceCode = '',
  outcome = '',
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
  if (userId) params.user_id = userId
  if (action.trim()) params.action = action.trim()
  if (resourceCode.trim()) params.resource_code = resourceCode.trim()
  if (outcome && outcome !== 'all') params.outcome = outcome
  if (search.trim()) params.search = search.trim()
  if (fromDate) params.from_date = fromDate
  if (toDate) params.to_date = toDate

  const response = await api.get('/analytics/activities', { params })
  return response.data
}

export async function listLoginHistory({
  userId = '',
  email = '',
  success = null,
  ipAddress = '',
  fromDate = '',
  toDate = '',
  page = 1,
  pageSize = 10,
} = {}) {
  const params = {
    page,
    page_size: pageSize,
  }
  if (userId) params.user_id = userId
  if (email.trim()) params.email = email.trim()
  if (typeof success === 'boolean') params.success = success
  if (ipAddress.trim()) params.ip_address = ipAddress.trim()
  if (fromDate) params.from_date = fromDate
  if (toDate) params.to_date = toDate

  const response = await api.get('/analytics/login-history', { params })
  return response.data
}

export async function getUserBehaviourProfile(userId) {
  const response = await api.get(`/analytics/users/${encodeURIComponent(userId)}/profile`)
  return response.data
}
