import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

import api from '../api'
import {
  approveDevice,
  getDeviceById,
  getDeviceSummaryCounts,
  listDevices,
  registerDevice,
  revokeDevice,
  sendDeviceHeartbeat,
  untrustDevice,
} from '../deviceService'
import {
  acknowledgeRiskAlert,
  evaluateRisk,
  getRiskAssessmentById,
  getRiskStats,
  listRiskAlerts,
  listRiskAssessments,
} from '../riskService'

describe('Live Device Trust service (/api/devices)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists devices with canonical query parameters and no double /api prefix', async () => {
    api.get.mockResolvedValueOnce({ data: { items: [], total: 0, total_pages: 0 } })

    const res = await listDevices({
      search: 'workstation',
      trustStatus: 'PENDING',
      osFamily: 'Windows',
      sortBy: 'trust_score',
      sortOrder: 'asc',
      page: 2,
      pageSize: 10,
    })

    expect(api.get).toHaveBeenCalledWith('/devices', {
      params: {
        search: 'workstation',
        trust_status: 'PENDING',
        os_family: 'Windows',
        sort_by: 'trust_score',
        sort_order: 'asc',
        page: 2,
        page_size: 10,
      },
    })
    expect(res.total).toBe(0)
  })

  it('fetches authoritative summary counts across all four canonical trust statuses', async () => {
    api.get
      .mockResolvedValueOnce({ data: { total: 12 } })
      .mockResolvedValueOnce({ data: { total: 7 } })
      .mockResolvedValueOnce({ data: { total: 2 } })
      .mockResolvedValueOnce({ data: { total: 2 } })
      .mockResolvedValueOnce({ data: { total: 1 } })

    const counts = await getDeviceSummaryCounts()

    expect(counts).toEqual({
      total: 12,
      trusted: 7,
      pending: 2,
      untrusted: 2,
      revoked: 1,
    })
    expect(api.get).toHaveBeenCalledTimes(5)
  })

  it('registers a device without ever sending client-controlled trust_status or trust_score', async () => {
    api.post.mockResolvedValueOnce({
      data: { id: 'dev-1', name: 'Work Laptop', trust_status: 'PENDING', trust_score: 50 },
    })

    const created = await registerDevice({
      clientDeviceUuid: '11111111-1111-4111-8111-111111111111',
      name: '  Work Laptop  ',
      deviceType: 'Laptop',
      osFamily: 'Windows',
      osVersion: 'Windows 11',
      browser: 'Chrome 134',
      networkZone: 'Corporate VPN',
      trust_status: 'TRUSTED',
      trust_score: 100,
    })

    expect(api.post).toHaveBeenCalledTimes(1)
    const [path, payload] = api.post.mock.calls[0]
    expect(path).toBe('/devices/register')
    expect(payload).toEqual({
      name: 'Work Laptop',
      device_type: 'Laptop',
      os_family: 'Windows',
      client_device_uuid: '11111111-1111-4111-8111-111111111111',
      os_version: 'Windows 11',
      browser: 'Chrome 134',
      network_zone: 'Corporate VPN',
    })
    expect(payload).not.toHaveProperty('trust_status')
    expect(payload).not.toHaveProperty('trust_score')
    expect(created.trust_status).toBe('PENDING')
  })

  it('calls approve, untrust, revoke, detail, and heartbeat endpoints with exact paths', async () => {
    api.get.mockResolvedValueOnce({ data: { id: 'dev-1', verification_history: [] } })
    api.post
      .mockResolvedValueOnce({ data: { id: 'dev-1', trust_status: 'TRUSTED' } })
      .mockResolvedValueOnce({ data: { id: 'dev-1', trust_status: 'UNTRUSTED' } })
      .mockResolvedValueOnce({ data: { id: 'dev-1', trust_status: 'REVOKED' } })
      .mockResolvedValueOnce({ data: { id: 'dev-1', last_seen_at: '2026-12-25T10:00:00Z' } })

    await getDeviceById('dev-1')
    await approveDevice('dev-1', 'Verified by IT')
    await untrustDevice('dev-1', 'Posture drift')
    await revokeDevice('dev-1', 'Lost laptop')
    await sendDeviceHeartbeat('dev-1', { browser: 'Chrome 134', networkZone: 'Office' })

    expect(api.get).toHaveBeenCalledWith('/devices/dev-1')
    expect(api.post).toHaveBeenNthCalledWith(1, '/devices/dev-1/approve', { reason: 'Verified by IT' })
    expect(api.post).toHaveBeenNthCalledWith(2, '/devices/dev-1/untrust', { reason: 'Posture drift' })
    expect(api.post).toHaveBeenNthCalledWith(3, '/devices/dev-1/revoke', { reason: 'Lost laptop' })
    expect(api.post).toHaveBeenNthCalledWith(4, '/devices/dev-1/heartbeat', {
      browser: 'Chrome 134',
      network_zone: 'Office',
    })
  })
})

describe('Live Risk Assessment service (/api/risk)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches risk stats, filtered assessment history, and single assessment details', async () => {
    api.get
      .mockResolvedValueOnce({ data: { total_assessments: 42, average_score: 36.5 } })
      .mockResolvedValueOnce({ data: { items: [], total: 0, total_pages: 0 } })
      .mockResolvedValueOnce({ data: { id: 'rsk-1', score: 75, risk_level: 'HIGH' } })

    const stats = await getRiskStats()
    await listRiskAssessments({
      search: 'alice',
      riskLevel: 'HIGH',
      recommendedAction: 'DENY',
      fromDate: '2026-12-20T00:00:00Z',
      sortBy: 'score',
      sortOrder: 'desc',
      page: 1,
      pageSize: 8,
    })
    const detail = await getRiskAssessmentById('rsk-1')

    expect(stats.total_assessments).toBe(42)
    expect(api.get).toHaveBeenNthCalledWith(1, '/risk/stats')
    expect(api.get).toHaveBeenNthCalledWith(2, '/risk/assessments', {
      params: {
        search: 'alice',
        risk_level: 'HIGH',
        recommended_action: 'DENY',
        from_date: '2026-12-20T00:00:00Z',
        sort_by: 'score',
        sort_order: 'desc',
        page: 1,
        page_size: 8,
      },
    })
    expect(api.get).toHaveBeenNthCalledWith(3, '/risk/assessments/rsk-1')
    expect(detail.risk_level).toBe('HIGH')
  })

  it('calls POST /risk/evaluate without client-submitted score, level, trust, or decision fields', async () => {
    api.post.mockResolvedValueOnce({
      data: { id: 'rsk-2', score: 45, risk_level: 'MEDIUM', recommended_action: 'STEP_UP_MFA' },
    })

    const evaluated = await evaluateRisk({
      clientDeviceUuid: '22222222-2222-4222-8222-222222222222',
      resourceCode: 'finance-portal',
      risk_score: 0,
      risk_level: 'LOW',
      trust_status: 'TRUSTED',
      recommended_action: 'ALLOW',
    })

    const [path, payload] = api.post.mock.calls[0]
    expect(path).toBe('/risk/evaluate')
    expect(payload).toEqual({
      client_device_uuid: '22222222-2222-4222-8222-222222222222',
      resource_code: 'finance-portal',
    })
    expect(payload).not.toHaveProperty('risk_score')
    expect(payload).not.toHaveProperty('score')
    expect(payload).not.toHaveProperty('risk_level')
    expect(payload).not.toHaveProperty('trust_status')
    expect(payload).not.toHaveProperty('recommended_action')
    expect(evaluated.recommended_action).toBe('STEP_UP_MFA')
  })

  it('lists and acknowledges risk-scoped unified security alerts', async () => {
    api.get.mockResolvedValueOnce({ data: { items: [{ id: 'alr-1', source: 'RISK' }], total: 1 } })
    api.post.mockResolvedValueOnce({ data: { id: 'alr-1', status: 'ACKNOWLEDGED' } })

    const alerts = await listRiskAlerts({ status: 'OPEN', severity: 'HIGH', page: 1, pageSize: 10 })
    const ack = await acknowledgeRiskAlert('alr-1')

    expect(api.get).toHaveBeenCalledWith('/risk/alerts', {
      params: { status: 'OPEN', severity: 'HIGH', page: 1, page_size: 10 },
    })
    expect(api.post).toHaveBeenCalledWith('/risk/alerts/alr-1/acknowledge')
    expect(alerts.items[0].source).toBe('RISK')
    expect(ack.status).toBe('ACKNOWLEDGED')
  })
})
