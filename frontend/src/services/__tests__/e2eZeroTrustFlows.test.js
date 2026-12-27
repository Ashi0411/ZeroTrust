import { afterEach, describe, expect, it, vi } from 'vitest'
import api from '../api'
import { verifyStepUpMfa } from '../mfaService'
import { accessProtectedResource, requestResourceAccess } from '../policyAccessService'

describe('End-to-end Zero Trust frontend API flow (STEP_UP_MFA -> OTP -> ALLOW -> PEP)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('completes STEP_UP_MFA challenge with fresh OTP and re-evaluates to ALLOW', async () => {
    const postSpy = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce({
        data: {
          decision: 'STEP_UP_MFA',
          access_request_id: 'req-101',
          risk_score: 45,
          risk_level: 'MEDIUM',
          reasons: ['Medium risk requires Step-Up MFA.'],
        },
      })
      .mockResolvedValueOnce({
        data: {
          step_up_token: 'live-step-up-jwt',
          expires_in: 300,
        },
      })
      .mockResolvedValueOnce({
        data: {
          decision: 'ALLOW',
          access_request_id: 'req-102',
          step_up_verified: true,
        },
      })

    const getSpy = vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        resource: { id: 'res-docs', name: 'Internal Confidential Documents' },
        portal_data: { organization: 'ABC Technologies' },
      },
    })

    const first = await requestResourceAccess({ resourceId: 'res-docs' })
    expect(first.decision).toBe('STEP_UP_MFA')

    const stepUp = await verifyStepUpMfa({
      accessRequestId: first.access_request_id,
      otpCode: '123456',
    })
    expect(stepUp.step_up_token).toBe('live-step-up-jwt')

    const second = await requestResourceAccess({
      resourceId: 'res-docs',
      stepUpToken: stepUp.step_up_token,
    })
    expect(second.decision).toBe('ALLOW')
    expect(postSpy).toHaveBeenLastCalledWith(
      '/access/request',
      { resource_id: 'res-docs', step_up_token: 'live-step-up-jwt' },
      { headers: { 'X-Step-Up-Token': 'live-step-up-jwt' } },
    )

    const portal = await accessProtectedResource('res-docs', stepUp.step_up_token)
    expect(getSpy).toHaveBeenCalledWith('/resources/res-docs/access', {
      headers: { 'X-Step-Up-Token': 'live-step-up-jwt' },
    })
    expect(portal.portal_data.organization).toBe('ABC Technologies')
  })
})
