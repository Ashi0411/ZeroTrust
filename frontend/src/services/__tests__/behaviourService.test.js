import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

import api from '../api'
import {
  getAnalyticsTrends,
  getUserBehaviourProfile,
  listActivities,
  listAnomalies,
  listLoginHistory,
  resolveAnomaly,
} from '../behaviourService'

describe('Live User Behaviour Analytics service (/api/analytics)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches live UBA trends for 24h, 7d, or 30d windows without /api prefix duplication', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        window: '30d',
        monitored_users_count: 14,
        total_anomalies: 5,
        active_anomalies: 2,
        critical_or_high_anomalies: 1,
        login_trends: [],
        hourly_activity: [],
        activity_categories: [],
        anomaly_type_counts: [],
      },
    })

    const trends = await getAnalyticsTrends({ window: '30d' })

    expect(api.get).toHaveBeenCalledWith('/analytics/trends', {
      params: { window: '30d' },
    })
    expect(trends.monitored_users_count).toBe(14)
  })

  it('lists anomalies with severity, pattern, resolved, and search filters', async () => {
    api.get.mockResolvedValueOnce({ data: { items: [], total: 0, total_pages: 0 } })

    await listAnomalies({
      search: 'alice',
      severity: 'HIGH',
      anomalyType: 'REPEATED_FAILED_LOGINS',
      resolved: false,
      page: 2,
      pageSize: 20,
    })

    expect(api.get).toHaveBeenCalledWith('/analytics/anomalies', {
      params: {
        search: 'alice',
        severity: 'HIGH',
        anomaly_type: 'REPEATED_FAILED_LOGINS',
        resolved: false,
        page: 2,
        page_size: 20,
      },
    })
  })

  it('lists user activities with search, action, resource, and outcome filters', async () => {
    api.get.mockResolvedValueOnce({ data: { items: [], total: 0, total_pages: 0 } })

    await listActivities({
      search: 'finance',
      action: 'EXPORT',
      resourceCode: 'finance-portal',
      outcome: 'DENY',
      page: 1,
      pageSize: 10,
    })

    expect(api.get).toHaveBeenCalledWith('/analytics/activities', {
      params: {
        search: 'finance',
        action: 'EXPORT',
        resource_code: 'finance-portal',
        outcome: 'DENY',
        page: 1,
        page_size: 10,
      },
    })
  })

  it('lists login history with email, success/failure, and IP filters', async () => {
    api.get.mockResolvedValueOnce({ data: { items: [], total: 0, total_pages: 0 } })

    await listLoginHistory({
      email: 'alice@abctech.com',
      success: false,
      ipAddress: '10.0.0.5',
      page: 1,
      pageSize: 10,
    })

    expect(api.get).toHaveBeenCalledWith('/analytics/login-history', {
      params: {
        email: 'alice@abctech.com',
        success: false,
        ip_address: '10.0.0.5',
        page: 1,
        page_size: 10,
      },
    })
  })

  it('fetches user behaviour profile and resolves anomalies against live endpoints', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        user: { id: 'u-1', email: 'alice@abctech.com', full_name: 'Alice' },
        baseline: { typical_hours_utc: '08:00-17:00 UTC', known_subnets: ['10.0.0.0/24'] },
        active_anomalies_count: 1,
        recent_anomalies: [],
        recent_logins: [],
        recent_activities: [],
      },
    })
    api.post.mockResolvedValueOnce({
      data: { id: 'anm-1', resolved_at: '2026-12-25T10:30:00Z' },
    })

    const profile = await getUserBehaviourProfile('u-1')
    const resolved = await resolveAnomaly('anm-1')

    expect(api.get).toHaveBeenCalledWith('/analytics/users/u-1/profile')
    expect(api.post).toHaveBeenCalledWith('/analytics/anomalies/anm-1/resolve')
    expect(profile.user.email).toBe('alice@abctech.com')
    expect(resolved.resolved_at).toBe('2026-12-25T10:30:00Z')
  })
})
