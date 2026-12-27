/**
 * Zero Trust Dynamic Policies, Protected Resources, and PDP/PEP Access Requests
 * API service targeting Minal's Prompt 07 endpoints (`/api/policies`, `/api/resources`,
 * `/api/access`).
 *
 * Security rules enforced on client:
 * - Never submits `risk_score`, `risk_level`, `trust_status`, or `decision` fields.
 * - Attaches `X-Device-Id` (automatically via Axios) and optional `step_up_token`.
 * - Handles `403 Forbidden` DENY decisions cleanly with sanitized reasons.
 * - Isolated fallback activates ONLY when `VITE_USE_API` is false (pre-Checkpoint 4).
 */

import { env } from '../config/env'
import {
  fallbackAccessRequests,
  fallbackPolicies,
  fallbackResources,
} from '../data/policyAccessFallback'
import { getStepUpToken, setStepUpToken } from '../utils/authStorage'
import { getOrCreateDeviceId } from '../utils/deviceId'
import api from './api'

let mockPoliciesStore = structuredClone(fallbackPolicies)
let mockRequestsStore = structuredClone(fallbackAccessRequests)
const mockResourcesStore = structuredClone(fallbackResources)

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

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
        reasons: Array.isArray(responseData.reasons) && responseData.reasons.length > 0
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
  if (env.useApi) {
    const response = await api.get('/policies')
    return normalizeList(response.data)
  }

  await wait(120)
  return structuredClone(mockPoliciesStore).sort((a, b) => a.priority - b.priority)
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

  if (env.useApi) {
    const response = await api.post('/policies', payload)
    return response.data
  }

  await wait(150)
  const resource = mockResourcesStore.find((r) => r.id === payload.resource_id)
  const created = {
    id: `pol-${Date.now()}`,
    ...payload,
    resource_name: resource?.name ?? 'Global (All Resources)',
    updated_at: new Date().toISOString(),
  }
  mockPoliciesStore = [...mockPoliciesStore, created]
  return structuredClone(created)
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

  if (env.useApi) {
    const response = await api.patch(`/policies/${encodeURIComponent(policyId)}`, payload)
    return response.data
  }

  await wait(140)
  const idx = mockPoliciesStore.findIndex((p) => p.id === policyId)
  if (idx === -1) throw new Error('Policy not found.')
  const nextResourceId =
    payload.resource_id !== undefined ? payload.resource_id : mockPoliciesStore[idx].resource_id
  const resource = mockResourcesStore.find((r) => r.id === nextResourceId)
  const updated = {
    ...mockPoliciesStore[idx],
    ...payload,
    resource_name: resource?.name ?? 'Global (All Resources)',
    updated_at: new Date().toISOString(),
  }
  mockPoliciesStore = mockPoliciesStore.map((p, i) => (i === idx ? updated : p))
  return structuredClone(updated)
}

export async function deletePolicy(policyId) {
  if (env.useApi) {
    await api.delete(`/policies/${encodeURIComponent(policyId)}`)
    return true
  }

  await wait(140)
  mockPoliciesStore = mockPoliciesStore.filter((p) => p.id !== policyId)
  return true
}

/* -------------------------------------------------------------------------- */
/* Protected Resources (`/api/resources`)                                      */
/* -------------------------------------------------------------------------- */

export async function listResources() {
  if (env.useApi) {
    const response = await api.get('/resources')
    return normalizeList(response.data)
  }

  await wait(120)
  return structuredClone(mockResourcesStore)
}

export async function accessProtectedResource(resourceId, stepUpToken = null) {
  if (env.useApi) {
    const headers = {}
    const token = stepUpToken || getStepUpToken()
    if (token) headers['X-Step-Up-Token'] = token
    const response = await api.get(`/resources/${encodeURIComponent(resourceId)}/access`, {
      headers,
    })
    return response.data
  }

  await wait(100)
  const resource = mockResourcesStore.find((r) => r.id === resourceId)
  if (!resource) throw new Error('Protected resource not found.')
  return {
    resource,
    granted_at: new Date().toISOString(),
    source: 'fallback_mock',
  }
}

/* -------------------------------------------------------------------------- */
/* PDP Access Evaluation & History (`/api/access/request`, `/api/access/requests`) */
/* -------------------------------------------------------------------------- */

export async function requestResourceAccess({
  resourceId,
  stepUpToken = null,
  currentUser = null,
}) {
  // Zero Client Trust: NEVER submit risk_score, risk_level, trust_status, or decision.
  const payload = { resource_id: resourceId }
  const effectiveToken = stepUpToken || null
  if (effectiveToken) {
    payload.step_up_token = effectiveToken
  }

  if (env.useApi) {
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

  // Preview fallback PDP simulation (demonstrates ALLOW, STEP_UP_MFA, and DENY flows)
  await wait(220)
  const resource = mockResourcesStore.find((r) => r.id === resourceId)
  if (!resource) throw new Error('Protected resource not found.')

  const user = currentUser ?? {
    id: 'preview-user',
    email: 'operator@abctech.com',
    full_name: 'ZeroTrust Operator',
    roles: ['Admin'],
    status: 'ACTIVE',
  }
  const userRoles = Array.isArray(user.roles) ? user.roles : ['Employee']
  const matchingPolicies = mockPoliciesStore
    .filter((p) => p.is_enabled && (!p.resource_id || p.resource_id === resource.id))
    .sort((a, b) => a.priority - b.priority)
  const activePolicy = matchingPolicies[0] ?? null

  const deviceLabel = `Browser (${getOrCreateDeviceId().slice(0, 8)})`
  const nowIso = new Date().toISOString()

  let decision = 'ALLOW'
  let riskScore = 14
  let riskLevel = 'LOW'
  let reasons = []
  let stepUpVerified = Boolean(effectiveToken)

  // 1. Policy role check (Hard DENY — Step-Up MFA can NEVER override)
  if (
    activePolicy &&
    Array.isArray(activePolicy.allowed_roles) &&
    activePolicy.allowed_roles.length > 0 &&
    !userRoles.some((role) => activePolicy.allowed_roles.includes(role))
  ) {
    decision = 'DENY'
    riskScore = 76
    riskLevel = 'HIGH'
    reasons = [
      `Access policy "${activePolicy.name}" restricts ${resource.name} to roles: ${activePolicy.allowed_roles.join(', ')}.`,
      'Required IAM authorization not satisfied; Step-Up MFA cannot override policy denial.',
    ]
  } else if (resource.code === 'confidential-docs' && activePolicy && activePolicy.max_risk_score < 30) {
    // Demonstrate deterministic HIGH-risk DENY flow on Confidential Documents when strict cap applies
    decision = 'DENY'
    riskScore = 74
    riskLevel = 'HIGH'
    reasons = [
      `Contextual risk score (74/100 · HIGH) exceeds "${activePolicy.name}" maximum risk threshold (${activePolicy.max_risk_score}).`,
      'Scores ≥ 70 trigger mandatory DENY per Zero Trust policy.',
    ]
  } else if (
    (resource.sensitivity === 'HIGH' || resource.sensitivity === 'CRITICAL') &&
    !effectiveToken
  ) {
    // Demonstrate STEP_UP_MFA challenge -> OTP -> re-submit with step_up_token -> ALLOW
    decision = 'STEP_UP_MFA'
    riskScore = 44
    riskLevel = 'MEDIUM'
    reasons = [
      `${resource.name} is classified ${resource.sensitivity} sensitivity and requires fresh Step-Up MFA.`,
      'Contextual risk evaluated at 44/100 (MEDIUM); verify TOTP to re-evaluate access.',
    ]
  } else {
    decision = 'ALLOW'
    riskScore = effectiveToken ? 18 : 14
    riskLevel = 'LOW'
    reasons = effectiveToken
      ? [
          'Fresh Step-Up MFA token verified by backend MFA service.',
          `All checks passed under "${activePolicy?.name ?? 'Default Zero Trust Policy'}" (Risk ${riskScore}/100).`,
        ]
      : [
          `Role, device trust, and risk checks passed (Risk ${riskScore}/100 · LOW).`,
          activePolicy ? `Approved under policy "${activePolicy.name}".` : 'Default policy satisfied.',
        ]
    if (effectiveToken) {
      setStepUpToken(null)
    }
  }

  const record = {
    id: `req-${Date.now()}`,
    access_request_id: `req-${Date.now()}`,
    user_id: user.id,
    user_email: user.email,
    user_name: user.full_name,
    device_id: getOrCreateDeviceId(),
    device_name: deviceLabel,
    resource_id: resource.id,
    resource_name: resource.name,
    resource_code: resource.code,
    decision,
    risk_score: riskScore,
    risk_level: riskLevel,
    reasons,
    evaluated_policy_ids: activePolicy ? [activePolicy.id] : [],
    step_up_verified: stepUpVerified,
    created_at: nowIso,
    source: 'fallback_mock',
  }

  mockRequestsStore = [record, ...mockRequestsStore]
  return structuredClone(record)
}

export async function listAccessRequests({
  search = '',
  decision = '',
  resourceId = '',
  page = 1,
  pageSize = 10,
} = {}) {
  if (env.useApi) {
    const params = { page, page_size: pageSize }
    if (search.trim()) params.search = search.trim()
    if (decision && decision !== 'all') params.decision = decision
    if (resourceId && resourceId !== 'all') params.resource_id = resourceId
    const response = await api.get('/access/requests', { params })
    return response.data
  }

  await wait(120)
  const q = search.trim().toLowerCase()
  const filtered = mockRequestsStore.filter((item) => {
    if (decision && decision !== 'all' && item.decision !== decision) return false
    if (resourceId && resourceId !== 'all' && item.resource_id !== resourceId) return false
    if (!q) return true
    return (
      (item.user_email ?? '').toLowerCase().includes(q) ||
      (item.user_name ?? '').toLowerCase().includes(q) ||
      (item.resource_name ?? '').toLowerCase().includes(q) ||
      (item.device_name ?? '').toLowerCase().includes(q) ||
      (item.reasons ?? []).some((r) => r.toLowerCase().includes(q))
    )
  })

  const total = filtered.length
  const totalPages = total > 0 ? Math.ceil(total / pageSize) : 0
  const start = (page - 1) * pageSize
  return {
    items: structuredClone(filtered.slice(start, start + pageSize)),
    total,
    page,
    page_size: pageSize,
    total_pages: totalPages,
    source: 'fallback_mock',
  }
}

export function resetFallbackPolicyAccessStore() {
  mockPoliciesStore = structuredClone(fallbackPolicies)
  mockRequestsStore = structuredClone(fallbackAccessRequests)
}
