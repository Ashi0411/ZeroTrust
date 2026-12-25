/**
 * Live Risk Assessment Engine API service (`/api/risk`).
 *
 * Connected directly to Prompt 04 FastAPI endpoints via centralized Axios (`./api`).
 * All risk scores, levels, contributing factors, and access decisions are computed
 * authoritatively on the backend — never calculated or overridden on the client.
 */

import api from './api'

export async function listRiskAssessments({
  search = '',
  riskLevel = '',
  recommendedAction = '',
  userId = '',
  fromDate = '',
  toDate = '',
  sortBy = 'created_at',
  sortOrder = 'desc',
  page = 1,
  pageSize = 8,
} = {}) {
  const params = {
    sort_by: sortBy,
    sort_order: sortOrder,
    page,
    page_size: pageSize,
  }
  if (search.trim()) params.search = search.trim()
  if (riskLevel && riskLevel !== 'all') params.risk_level = riskLevel
  if (recommendedAction && recommendedAction !== 'all') {
    params.recommended_action = recommendedAction
  }
  if (userId) params.user_id = userId
  if (fromDate) params.from_date = fromDate
  if (toDate) params.to_date = toDate

  const response = await api.get('/risk/assessments', { params })
  return response.data
}

export async function getRiskAssessmentById(assessmentId) {
  const response = await api.get(`/risk/assessments/${encodeURIComponent(assessmentId)}`)
  return response.data
}

export async function getRiskStats() {
  const response = await api.get('/risk/stats')
  return response.data
}

export async function evaluateRisk({
  userId = null,
  clientDeviceUuid = null,
  deviceId = null,
  resourceId = null,
  resourceCode = null,
} = {}) {
  // Never submit risk_score, risk_level, trust_status, or decision fields.
  const payload = {}
  if (userId) payload.user_id = userId
  if (clientDeviceUuid) payload.client_device_uuid = clientDeviceUuid
  if (deviceId) payload.device_id = deviceId
  if (resourceId) payload.resource_id = resourceId
  if (resourceCode) payload.resource_code = resourceCode

  const response = await api.post('/risk/evaluate', payload)
  return response.data
}

export async function listRiskAlerts({
  status = '',
  severity = '',
  search = '',
  page = 1,
  pageSize = 10,
} = {}) {
  const params = { page, page_size: pageSize }
  if (status && status !== 'all') params.status = status
  if (severity && severity !== 'all') params.severity = severity
  if (search.trim()) params.search = search.trim()

  const response = await api.get('/risk/alerts', { params })
  return response.data
}

export async function acknowledgeRiskAlert(alertId) {
  const response = await api.post(`/risk/alerts/${encodeURIComponent(alertId)}/acknowledge`)
  return response.data
}
