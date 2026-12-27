import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

import api from '../api'
import * as securityService from '../securityService'

describe('Live Security Monitoring & Read-Only Audit Logs service (/api/security)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists security events with PDP decision, severity, event type, and search filters', async () => {
    api.get.mockResolvedValueOnce({ data: { items: [], total: 0, total_pages: 0 } })

    await securityService.listSecurityEvents({
      eventType: 'PDP_DECISION',
      severity: 'HIGH',
      decision: 'DENY',
      search: 'finance',
      fromDate: '2026-12-20T00:00:00Z',
      page: 2,
      pageSize: 20,
    })

    expect(api.get).toHaveBeenCalledWith('/security/events', {
      params: {
        event_type: 'PDP_DECISION',
        severity: 'HIGH',
        decision: 'DENY',
        search: 'finance',
        from_date: '2026-12-20T00:00:00Z',
        page: 2,
        page_size: 20,
      },
    })
  })

  it('fetches event severity counts across CRITICAL, HIGH, MEDIUM, and LOW', async () => {
    api.get
      .mockResolvedValueOnce({ data: { total: 40 } })
      .mockResolvedValueOnce({ data: { total: 4 } })
      .mockResolvedValueOnce({ data: { total: 10 } })
      .mockResolvedValueOnce({ data: { total: 16 } })
      .mockResolvedValueOnce({ data: { total: 10 } })

    const counts = await securityService.getEventSeverityCounts()

    expect(counts).toEqual({
      total: 40,
      CRITICAL: 4,
      HIGH: 10,
      MEDIUM: 16,
      LOW: 10,
    })
    expect(api.get).toHaveBeenCalledTimes(5)
  })

  it('fetches single event details and monitoring dashboard trends', async () => {
    api.get
      .mockResolvedValueOnce({ data: { id: 'ev-1', decision: 'STEP_UP_MFA' } })
      .mockResolvedValueOnce({ data: { activity: { '7d': [] }, alerts_by_source: [] } })

    const detail = await securityService.getSecurityEventById('ev-1')
    const trends = await securityService.getMonitoringTrends()

    expect(api.get).toHaveBeenNthCalledWith(1, '/security/events/ev-1')
    expect(api.get).toHaveBeenNthCalledWith(2, '/dashboard/stats')
    expect(detail.decision).toBe('STEP_UP_MFA')
    expect(trends.alerts_by_source).toEqual([])
  })

  it('lists unified alerts and sends acknowledge/resolve actions with optional analyst note', async () => {
    api.get.mockResolvedValueOnce({ data: { items: [], total: 0, total_pages: 0 } })
    api.post
      .mockResolvedValueOnce({ data: { id: 'alr-1', status: 'ACKNOWLEDGED' } })
      .mockResolvedValueOnce({ data: { id: 'alr-1', status: 'RESOLVED' } })

    await securityService.listSecurityAlerts({
      source: 'PDP',
      severity: 'CRITICAL',
      status: 'OPEN',
      search: 'vault',
      page: 1,
      pageSize: 10,
    })
    const acked = await securityService.acknowledgeSecurityAlert('alr-1', 'Triaging now')
    const resolved = await securityService.resolveSecurityAlert('alr-1', 'Endpoint revoked')

    expect(api.get).toHaveBeenCalledWith('/security/alerts', {
      params: {
        source: 'PDP',
        severity: 'CRITICAL',
        status: 'OPEN',
        search: 'vault',
        page: 1,
        page_size: 10,
      },
    })
    expect(api.post).toHaveBeenNthCalledWith(1, '/security/alerts/alr-1/acknowledge', {
      note: 'Triaging now',
    })
    expect(api.post).toHaveBeenNthCalledWith(2, '/security/alerts/alr-1/resolve', {
      note: 'Endpoint revoked',
    })
    expect(acked.status).toBe('ACKNOWLEDGED')
    expect(resolved.status).toBe('RESOLVED')
  })

  it('queries read-only audit logs and exposes no delete or edit functions', async () => {
    api.get.mockResolvedValueOnce({ data: { items: [], total: 0, total_pages: 0 } })

    await securityService.listAuditLogs({
      action: 'ALERT_RESOLVED',
      targetType: 'alert',
      search: 'alr-1',
      page: 1,
      pageSize: 20,
    })

    expect(api.get).toHaveBeenCalledWith('/security/audit-logs', {
      params: {
        action: 'ALERT_RESOLVED',
        target_type: 'alert',
        search: 'alr-1',
        page: 1,
        page_size: 20,
      },
    })
    expect(securityService).not.toHaveProperty('deleteAuditLog')
    expect(securityService).not.toHaveProperty('updateAuditLog')
  })
})
