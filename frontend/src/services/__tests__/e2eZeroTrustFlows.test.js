import { beforeEach, describe, expect, it } from 'vitest'
import { verifyStepUpMfa } from '../mfaService'
import {
  accessProtectedResource,
  listAccessRequests,
  requestResourceAccess,
  resetFallbackPolicyAccessStore,
} from '../policyAccessService'

describe('End-to-End Zero Trust UI Decision Scenarios (Prompt 14)', () => {
  beforeEach(() => {
    resetFallbackPolicyAccessStore()
  })

  it('Scenario 1: Normal session + trusted context + allowed resource -> ALLOW', async () => {
    const decision = await requestResourceAccess({
      resourceId: 'res-project-portal',
      currentUser: {
        id: 'emp-1',
        email: 'devon@abctech.com',
        full_name: 'Devon Employee',
        roles: ['Employee'],
        status: 'ACTIVE',
      },
    })

    expect(decision.decision).toBe('ALLOW')
    expect(decision.risk_level).toBe('LOW')

    const portal = await accessProtectedResource('res-project-portal')
    expect(portal.resource.name).toBe('Project Management Portal')
  })

  it('Scenario 2: High-sensitivity resource -> STEP_UP_MFA -> OTP -> re-evaluation -> ALLOW', async () => {
    const managerUser = {
      id: 'mgr-1',
      email: 'mira.chen@abctech.com',
      full_name: 'Mira Chen',
      roles: ['Manager'],
      status: 'ACTIVE',
    }

    const challenge = await requestResourceAccess({
      resourceId: 'res-finance-portal',
      currentUser: managerUser,
    })
    expect(challenge.decision).toBe('STEP_UP_MFA')
    expect(challenge.access_request_id).toBeTruthy()

    const stepUp = await verifyStepUpMfa({
      accessRequestId: challenge.access_request_id,
      otpCode: '654321',
    })
    expect(stepUp.step_up_token).toBeTruthy()

    const reevaluated = await requestResourceAccess({
      resourceId: 'res-finance-portal',
      stepUpToken: stepUp.step_up_token,
      currentUser: managerUser,
    })
    expect(reevaluated.decision).toBe('ALLOW')
    expect(reevaluated.step_up_verified).toBe(true)
  })

  it('Scenario 3: Unauthorized role / strict high-risk resource -> DENY (never bypassed by MFA)', async () => {
    const employeeUser = {
      id: 'emp-2',
      email: 'lars.berg@abctech.com',
      full_name: 'Lars Berg',
      roles: ['Employee'],
      status: 'ACTIVE',
    }

    // Even if user supplies a fresh step_up_token, unauthorized department/role is hard-DENIED
    const stepUp = await verifyStepUpMfa({ otpCode: '111222' })
    const denied = await requestResourceAccess({
      resourceId: 'res-confidential-docs',
      stepUpToken: stepUp.step_up_token,
      currentUser: employeeUser,
    })

    expect(denied.decision).toBe('DENY')
    expect(denied.reasons.length).toBeGreaterThan(0)

    const history = await listAccessRequests({ decision: 'DENY', page: 1, pageSize: 20 })
    expect(history.items.some((item) => item.id === denied.id && item.decision === 'DENY')).toBe(
      true,
    )
  })
})
