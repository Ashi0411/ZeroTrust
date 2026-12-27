import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api', () => ({
  default: {
    get: vi.fn(),
  },
}))

import api from '../api'
import {
  loadCommandCenterDashboard,
  loadEmployeeDashboard,
} from '../dashboardService'

describe('Live Main Dashboard service (/api/dashboard/stats & role-aware loaders)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads Command Center KPIs, charts, decision breakdown, and activities strictly from live APIs', async () => {
    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/stats') {
        return Promise.resolve({
          data: {
            generated_at: '2026-12-26T00:00:00Z',
            summary: {
              total_users: 24,
              active_users: 21,
              registered_devices: 15,
              trusted_devices: 10,
              trusted_device_percent: 67,
              active_sessions: 8,
              high_risk_events: 4,
              open_alerts: 3,
              critical_alerts: 1,
              active_anomalies: 2,
              average_risk_score: 31.5,
            },
            activity: { '24h': [], '7d': [{ label: '26 Dec', authentications: 12, decisions: 9, alerts: 2 }], '30d': [] },
            risk_distribution: [
              { level: 'LOW', count: 10 },
              { level: 'MEDIUM', count: 5 },
              { level: 'HIGH', count: 2 },
              { level: 'CRITICAL', count: 1 },
            ],
            device_trust: [
              { status: 'TRUSTED', count: 10, percent: 67 },
              { status: 'PENDING', count: 2, percent: 13 },
              { status: 'UNTRUSTED', count: 2, percent: 13 },
              { status: 'REVOKED', count: 1, percent: 7 },
            ],
            alerts_by_source: [{ source: 'RISK', count: 2 }],
            recent_events: [],
            watched_devices: [],
          },
        })
      }
      if (url === '/security/events') {
        const decision = config?.params?.decision
        if (decision === 'ALLOW') return Promise.resolve({ data: { total: 18 } })
        if (decision === 'STEP_UP_MFA') return Promise.resolve({ data: { total: 5 } })
        if (decision === 'DENY') return Promise.resolve({ data: { total: 4 } })
        return Promise.resolve({ data: { total: 27 } })
      }
      if (url === '/analytics/activities') {
        return Promise.resolve({
          data: {
            items: [
              {
                id: 'act-1',
                action: 'READ',
                resource_code: 'finance-portal',
                outcome: 'ALLOW',
                created_at: '2026-12-26T00:00:00Z',
              },
            ],
          },
        })
      }
      return Promise.reject(new Error(`Unexpected URL ${url}`))
    })

    const data = await loadCommandCenterDashboard({ includeSocFeeds: true })

    expect(data.summary.total_users).toBe(24)
    expect(data.summary.untrusted_devices).toBe(3) // 2 UNTRUSTED + 1 REVOKED
    expect(data.summary.blocked_access_requests).toBe(4)
    expect(data.summary.total_security_events).toBe(27)
    expect(data.decisions).toEqual({ ALLOW: 18, STEP_UP_MFA: 5, DENY: 4 })
    expect(data.recentActivities).toHaveLength(1)
    expect(data.riskDistribution.map((b) => b.level)).toEqual(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  })

  it('loads Employee dashboard without ever calling SOC-restricted /dashboard/stats', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/users/me/profile') {
        return Promise.resolve({
          data: { id: 'emp-1', email: 'emp@abctech.com', full_name: 'Emp User', mfa_enabled: true },
        })
      }
      if (url === '/devices') {
        return Promise.resolve({
          data: {
            total: 2,
            items: [
              { id: 'd-1', name: 'Work Laptop', trust_status: 'TRUSTED', trust_score: 90 },
              { id: 'd-2', name: 'Home Browser', trust_status: 'PENDING', trust_score: 50 },
            ],
          },
        })
      }
      if (url === '/resources') {
        return Promise.resolve({
          data: [
            { id: 'res-1', code: 'project-portal', name: 'Project Management Portal', sensitivity: 'LOW' },
          ],
        })
      }
      if (url === '/access/requests') {
        return Promise.resolve({ data: { items: [], total: 0, page: 1, page_size: 10, total_pages: 0 } })
      }
      return Promise.reject(new Error(`Unexpected URL ${url}`))
    })

    const data = await loadEmployeeDashboard()

    expect(api.get).not.toHaveBeenCalledWith('/dashboard/stats')
    expect(data.totalDevices).toBe(2)
    expect(data.trustedDevices).toBe(1)
    expect(data.pendingOrUntrusted).toBe(1)
    expect(data.resources.length).toBeGreaterThan(0)
  })
})
