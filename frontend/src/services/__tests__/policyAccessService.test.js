import { afterEach, describe, expect, it, vi } from 'vitest'
import api from '../api'
import {
  accessProtectedResource,
  createPolicy,
  listAccessRequests,
  listPolicies,
  listResources,
  requestResourceAccess,
} from '../policyAccessService'

describe('Policy, Resource, and PDP/PEP live API service contracts', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches policies and resources directly from FastAPI endpoints', async () => {
    const getSpy = vi
      .spyOn(api, 'get')
      .mockResolvedValueOnce({ data: [{ id: 'pol-1', name: 'Finance Policy', priority: 10 }] })
      .mockResolvedValueOnce({ data: [{ id: 'res-1', code: 'finance-portal', name: 'Finance Portal' }] })

    const policies = await listPolicies()
    const resources = await listResources()
    expect(getSpy).toHaveBeenNthCalledWith(1, '/policies')
    expect(getSpy).toHaveBeenNthCalledWith(2, '/resources')
    expect(policies).toHaveLength(1)
    expect(resources[0].code).toBe('finance-portal')
  })

  it('creates policies and never submits client-controlled risk or trust fields on access request', async () => {
    const postSpy = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce({ data: { id: 'pol-2', name: 'HR Policy', max_risk_score: 50 } })
      .mockResolvedValueOnce({ data: { decision: 'STEP_UP_MFA', access_request_id: 'req-1' } })

    const created = await createPolicy({ name: 'HR Policy', maxRiskScore: 50 })
    expect(created.id).toBe('pol-2')

    const decision = await requestResourceAccess({ resourceId: 'res-1' })
    expect(postSpy).toHaveBeenLastCalledWith('/access/request', { resource_id: 'res-1' }, { headers: {} })
    expect(decision.decision).toBe('STEP_UP_MFA')
  })

  it('handles 403 DENY responses gracefully and passes filter params on /access/requests', async () => {
    vi.spyOn(api, 'post').mockRejectedValueOnce({
      response: {
        status: 403,
        data: {
          decision: 'DENY',
          access_request_id: 'req-deny',
          risk_score: 85,
          risk_level: 'HIGH',
          reasons: ['High risk blocked'],
        },
      },
    })

    const denied = await requestResourceAccess({ resourceId: 'res-1' })
    expect(denied.decision).toBe('DENY')
    expect(denied.risk_score).toBe(85)
    expect(denied.reasons).toEqual(['High risk blocked'])

    const getSpy = vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        items: [
          {
            id: 'req-deny',
            user_email: 'emp@abctech.com',
            user_name: 'Emp',
            resource_name: 'HR Portal',
            resource_code: 'hr-portal',
            device_name: 'Browser Device',
            decision: 'DENY',
          },
        ],
        total: 1,
        page: 1,
        page_size: 10,
        total_pages: 1,
      },
    })

    const history = await listAccessRequests({
      search: 'HR',
      decision: 'DENY',
      resourceId: 'res-1',
      page: 1,
      pageSize: 10,
    })
    expect(getSpy).toHaveBeenCalledWith('/access/requests', {
      params: {
        page: 1,
        page_size: 10,
        search: 'HR',
        decision: 'DENY',
        resource_id: 'res-1',
      },
    })
    expect(history.items[0].user_email).toBe('emp@abctech.com')

    getSpy.mockResolvedValueOnce({ data: { portal_data: { organization: 'ABC Technologies' } } })
    const portal = await accessProtectedResource('res-1', 'step-up-token-123')
    expect(getSpy).toHaveBeenLastCalledWith('/resources/res-1/access', {
      headers: { 'X-Step-Up-Token': 'step-up-token-123' },
    })
    expect(portal.portal_data.organization).toBe('ABC Technologies')
  })
})
