/**
 * Zero Trust Dynamic Policies, Protected Resources, and PDP/PEP Access Requests
 * API service targeting `/api/policies`, `/api/resources`, and `/api/access`.
 *
 * Security rules enforced on client:
 * - Never submits `risk_score`, `risk_level`, `trust_status`, or `decision` fields.
 * - Attaches `X-Device-Id` (automatically via Axios) and optional `step_up_token`.
 * - Handles `403 Forbidden` DENY decisions cleanly with sanitized reasons.
 */

import { getStepUpToken, setStepUpToken } from '../utils/authStorage'
import api from './api'

function normalizeList(data) {
  if (Array.isArray(data)) return data
  return data?.items ?? []
}

function sanitizeDenyPayload(err) {
  const responseData = err?.response?.data
  if (responseData && typeof responseData === 'object') {
    if (responseData.decision === 'DENY') {
      return {
        decision: 'DENY',
        access_request_id: responseData.access_request_id ?? responseData.id ?? null,
        risk_score: responseData.risk_score ?? null,
        risk_level: responseData.risk_level ?? null,
        reasons:
          Array.isArray(responseData.reasons) && responseData.reasons.length > 0
            ? responseData.reasons
            : ['Access denied by Zero Trust Policy Decision Point.'],
      }
    }
    const detail = responseData.error ?? responseData.detail
    if (detail && typeof detail === 'object') {
      const reasons = Array.isArray(detail.details?.reasons)
        ? detail.details.reasons
        : [detail.message || 'Access denied by Zero Trust policy.']
      return {
        decision: 'DENY',
        access_request_id: detail.details?.access_request_id ?? null,
        risk_score: detail.details?.risk_score ?? null,
        risk_level: detail.details?.risk_level ?? null,
        reasons,
      }
    }
  }
  return {
    decision: 'DENY',
    access_request_id: null,
    risk_score: null,
    risk_level: null,
    reasons: [err instanceof Error ? err.message : 'Access denied by Zero Trust policy.'],
  }
}

/* -------------------------------------------------------------------------- */
/* Dynamic Access Policies (`/api/policies`)                                   */
/* -------------------------------------------------------------------------- */

export async function listPolicies() {
  const response = await api.get('/policies')
  return normalizeList(response.data)
}

export async function createPolicy({
  name,
  resourceId = null,
  allowedRoles = [],
  requiredPermission = null,
  minDeviceTrust = 'TRUSTED',
  maxRiskScore = 69,
  allowedHoursStart = null,
  allowedHoursEnd = null,
  priority = 100,
  isEnabled = true,
}) {
  const payload = {
    name: name.trim(),
    resource_id: resourceId || null,
    allowed_roles: allowedRoles,
    required_permission: requiredPermission?.trim() || null,
    min_device_trust: minDeviceTrust,
    max_risk_score: Number(maxRiskScore),
    allowed_hours_start:
      allowedHoursStart === '' || allowedHoursStart === null ? null : Number(allowedHoursStart),
    allowed_hours_end:
      allowedHoursEnd === '' || allowedHoursEnd === null ? null : Number(allowedHoursEnd),
    priority: Number(priority),
    is_enabled: Boolean(isEnabled),
  }

  const response = await api.post('/policies', payload)
  return response.data
}

export async function updatePolicy(policyId, fields) {
  const payload = {}
  if (fields.name !== undefined) payload.name = fields.name.trim()
  if (fields.resourceId !== undefined) payload.resource_id = fields.resourceId || null
  if (fields.allowedRoles !== undefined) payload.allowed_roles = fields.allowedRoles
  if (fields.requiredPermission !== undefined) {
    payload.required_permission = fields.requiredPermission?.trim() || null
  }
  if (fields.minDeviceTrust !== undefined) payload.min_device_trust = fields.minDeviceTrust
  if (fields.maxRiskScore !== undefined) payload.max_risk_score = Number(fields.maxRiskScore)
  if (fields.allowedHoursStart !== undefined) {
    payload.allowed_hours_start =
      fields.allowedHoursStart === '' || fields.allowedHoursStart === null
        ? null
        : Number(fields.allowedHoursStart)
  }
  if (fields.allowedHoursEnd !== undefined) {
    payload.allowed_hours_end =
      fields.allowedHoursEnd === '' || fields.allowedHoursEnd === null
        ? null
        : Number(fields.allowedHoursEnd)
  }
  if (fields.priority !== undefined) payload.priority = Number(fields.priority)
  if (fields.isEnabled !== undefined) payload.is_enabled = Boolean(fields.isEnabled)

  const response = await api.patch(`/policies/${encodeURIComponent(policyId)}`, payload)
  return response.data
}

export async function deletePolicy(policyId) {
  await api.delete(`/policies/${encodeURIComponent(policyId)}`)
  return true
}

/* -------------------------------------------------------------------------- */
/* Protected Resources (`/api/resources`)                                      */
/* -------------------------------------------------------------------------- */

export async function listResources() {
  const response = await api.get('/resources')
  return normalizeList(response.data)
}

export async function accessProtectedResource(resourceId, stepUpToken = null) {
  const headers = {}
  const token = stepUpToken || getStepUpToken()
  if (token) headers['X-Step-Up-Token'] = token
  const response = await api.get(`/resources/${encodeURIComponent(resourceId)}/access`, {
    headers,
  })
  return response.data
}

/* -------------------------------------------------------------------------- */
/* PDP Access Evaluation & History (`/api/access/request`, `/api/access/requests`) */
/* -------------------------------------------------------------------------- */

export async function requestResourceAccess({ resourceId, stepUpToken = null }) {
  // Zero Client Trust: NEVER submit risk_score, risk_level, trust_status, or decision.
  const payload = { resource_id: resourceId }
  const effectiveToken = stepUpToken || null
  if (effectiveToken) {
    payload.step_up_token = effectiveToken
  }

  try {
    const headers = effectiveToken ? { 'X-Step-Up-Token': effectiveToken } : {}
    const response = await api.post('/access/request', payload, { headers })
    const data = response.data
    if (data?.decision === 'ALLOW' && effectiveToken) {
      setStepUpToken(null)
    }
    return data
  } catch (err) {
    if (err?.response?.status === 403) {
      return sanitizeDenyPayload(err)
    }
    throw err
  }
}

export async function listAccessRequests({
  search = '',
  decision = '',
  resourceId = '',
  page = 1,
  pageSize = 10,
} = {}) {
  const params = { page, page_size: pageSize }
  if (search.trim()) params.search = search.trim()
  if (decision && decision !== 'all') params.decision = decision
  if (resourceId && resourceId !== 'all') params.resource_id = resourceId

  const response = await api.get('/access/requests', { params })
  return response.data
}
