/**
 * Live Main Dashboard API service (`/api/dashboard/stats` + module aggregates).
 *
 * Strictly zero fabricated statistics: all KPIs, charts, events, activities,
 * and decision counts are fetched from live FastAPI endpoints. Role-aware loaders
 * separate SOC/Admin/Manager (`/dashboard/stats`) from Employee-scoped views.
 */

import api from './api'
import { listAccessRequests, listResources } from './policyAccessService'

const RISK_BAND_META = {
  LOW: { name: 'Low', color: '#34d399' },
  MEDIUM: { name: 'Medium', color: '#fbbf24' },
  HIGH: { name: 'High', color: '#fb7185' },
  CRITICAL: { name: 'Critical', color: '#e11d48' },
}

const DEVICE_TRUST_META = {
  TRUSTED: { label: 'Trusted', tone: 'emerald', color: '#34d399' },
  PENDING: { label: 'Pending', tone: 'amber', color: '#fbbf24' },
  UNTRUSTED: { label: 'Untrusted', tone: 'rose', color: '#fb7185' },
  REVOKED: { label: 'Revoked', tone: 'violet', color: '#a78bfa' },
}

async function fetchDecisionBreakdown() {
  const [totalEventsRes, allowRes, stepUpRes, denyRes] = await Promise.all([
    api.get('/security/events', { params: { page: 1, page_size: 1 } }),
    api.get('/security/events', { params: { decision: 'ALLOW', page: 1, page_size: 1 } }),
    api.get('/security/events', { params: { decision: 'STEP_UP_MFA', page: 1, page_size: 1 } }),
    api.get('/security/events', { params: { decision: 'DENY', page: 1, page_size: 1 } }),
  ])

  return {
    totalEvents: totalEventsRes.data.total ?? 0,
    ALLOW: allowRes.data.total ?? 0,
    STEP_UP_MFA: stepUpRes.data.total ?? 0,
    DENY: denyRes.data.total ?? 0,
  }
}

/**
 * Loads the Admin / Security Analyst / Manager Command Center dataset from
 * `GET /api/dashboard/stats` enriched with live decision counts and recent
 * user activities (when permitted by the user's role).
 */
export async function loadCommandCenterDashboard({ includeSocFeeds = true } = {}) {
  const [statsRes, decisionCounts, recentActivitiesRes] = await Promise.all([
    api.get('/dashboard/stats'),
    includeSocFeeds ? fetchDecisionBreakdown().catch(() => null) : Promise.resolve(null),
    includeSocFeeds
      ? api
          .get('/analytics/activities', { params: { page: 1, page_size: 6 } })
          .then((r) => r.data)
          .catch(() => null)
      : Promise.resolve(null),
  ])

  const stats = statsRes.data
  const riskDistribution = (stats.risk_distribution ?? []).map((band) => {
    const meta = RISK_BAND_META[band.level] ?? { name: band.level, color: '#94a3b8' }
    return {
      level: band.level,
      name: meta.name,
      value: band.count ?? 0,
      color: meta.color,
    }
  })

  const deviceTrust = (stats.device_trust ?? []).map((band) => {
    const meta = DEVICE_TRUST_META[band.status] ?? {
      label: band.status,
      tone: 'amber',
      color: '#94a3b8',
    }
    return {
      status: band.status,
      label: meta.label,
      count: band.count ?? 0,
      percent: band.percent ?? 0,
      tone: meta.tone,
      color: meta.color,
    }
  })

  const untrustedCount =
    (deviceTrust.find((d) => d.status === 'UNTRUSTED')?.count ?? 0) +
    (deviceTrust.find((d) => d.status === 'REVOKED')?.count ?? 0)

  // Derive decision breakdown from live `/security/events` counts if available,
  // otherwise count from live `recent_events` returned by `/dashboard/stats`.
  const fallbackAllow = (stats.recent_events ?? []).filter((e) => e.decision === 'ALLOW').length
  const fallbackStepUp = (stats.recent_events ?? []).filter(
    (e) => e.decision === 'STEP_UP_MFA',
  ).length
  const fallbackDeny = (stats.recent_events ?? []).filter((e) => e.decision === 'DENY').length

  const decisions = decisionCounts
    ? {
        ALLOW: decisionCounts.ALLOW,
        STEP_UP_MFA: decisionCounts.STEP_UP_MFA,
        DENY: decisionCounts.DENY,
      }
    : {
        ALLOW: fallbackAllow,
        STEP_UP_MFA: fallbackStepUp,
        DENY: fallbackDeny,
      }

  const totalSecurityEvents =
    decisionCounts?.totalEvents ?? (stats.recent_events ?? []).length

  return {
    generatedAt: stats.generated_at,
    summary: {
      ...stats.summary,
      untrusted_devices: untrustedCount,
      blocked_access_requests: decisions.DENY,
      total_security_events: totalSecurityEvents,
    },
    activity: stats.activity ?? { '24h': [], '7d': [], '30d': [] },
    riskDistribution,
    deviceTrust,
    decisions,
    alertsBySource: stats.alerts_by_source ?? [],
    recentEvents: stats.recent_events ?? [],
    watchedDevices: stats.watched_devices ?? [],
    recentActivities: recentActivitiesRes?.items ?? [],
  }
}

/**
 * Loads the Employee-scoped Security & Resources Overview using only endpoints
 * accessible to standard Employee accounts (never calls SOC-only `/dashboard/stats`).
 */
export async function loadEmployeeDashboard() {
  const [profileRes, devicesRes, resourcesList, requestsRes] = await Promise.all([
    api
      .get('/users/me/profile')
      .then((r) => r.data)
      .catch(() => null),
    api
      .get('/devices', { params: { page: 1, page_size: 8 } })
      .then((r) => r.data)
      .catch(() => ({ items: [], total: 0 })),
    listResources().catch(() => []),
    listAccessRequests({ page: 1, pageSize: 8 }).catch(() => ({ items: [], total: 0 })),
  ])

  const devices = devicesRes?.items ?? []
  const trustedDevices = devices.filter((d) => d.trust_status === 'TRUSTED').length
  const pendingOrUntrusted = devices.filter((d) => d.trust_status !== 'TRUSTED').length

  return {
    generatedAt: new Date().toISOString(),
    profile: profileRes,
    devices,
    totalDevices: devicesRes?.total ?? devices.length,
    trustedDevices,
    pendingOrUntrusted,
    resources: resourcesList,
    recentRequests: requestsRes?.items ?? [],
    totalRequests: requestsRes?.total ?? 0,
  }
}
