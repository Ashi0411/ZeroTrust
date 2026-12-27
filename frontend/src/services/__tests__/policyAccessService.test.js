import { beforeEach, describe, expect, it } from 'vitest'
import { verifyStepUpMfa } from '../mfaService'
import {
  accessProtectedResource,
  createPolicy,
  deletePolicy,
  listAccessRequests,
  listPolicies,
  listResources,
  requestResourceAccess,
  resetFallbackPolicyAccessStore,
  updatePolicy,
} from '../policyAccessService'

describe('Zero Trust Policies, Protected Resources & PDP Decision Flows', () => {
  beforeEach(() => {
    resetFallbackPolicyAccessStore()
  })

  it('supports dynamic access policy CRUD and enable/disable lifecycle', async () => {
    const initial = await listPolicies()
    expect(initial.length).toBe(5)

    const created = await createPolicy({
      name: 'After-Hours Finance Guard',
      resourceId: 'res-finance-portal',
      allowedRoles: ['Admin', 'Manager'],
      requiredPermission: 'resource:finance:access',
      minDeviceTrust: 'TRUSTED',
      maxRiskScore: 35,
      allowedHoursStart: 8,
      allowedHoursEnd: 18,
      priority: 15,
      isEnabled: true,
    })
    expect(created.name).toBe('After-Hours Finance Guard')
    expect(created.max_risk_score).toBe(35)
    expect(created.is_enabled).toBe(true)

    const disabled = await updatePolicy(created.id, { isEnabled: false, maxRiskScore: 40 })
    expect(disabled.is_enabled).toBe(false)
    expect(disabled.max_risk_score).toBe(40)

    expect(await deletePolicy(created.id)).toBe(true)
    const afterDelete = await listPolicies()
    expect(afterDelete.length).toBe(5)
  })

  it('handles all three PDP decision flows: ALLOW, STEP_UP_MFA -> OTP -> ALLOW, and DENY', async () => {
    const resources = await listResources()
    expect(resources.length).toBe(5)

    // 1. ALLOW flow (Project Management Portal — LOW sensitivity)
    const allowDecision = await requestResourceAccess({ resourceId: 'res-project-portal' })
    expect(allowDecision.decision).toBe('ALLOW')
    const portalData = await accessProtectedResource('res-project-portal')
    expect(portalData.resource.code).toBe('project-portal')

    // 2. STEP_UP_MFA flow (Finance Portal — HIGH sensitivity) -> OTP -> re-submit -> ALLOW
    const challenge = await requestResourceAccess({ resourceId: 'res-finance-portal' })
    expect(challenge.decision).toBe('STEP_UP_MFA')
    expect(challenge.reasons.length).toBeGreaterThan(0)

    const stepUpResult = await verifyStepUpMfa({
      accessRequestId: challenge.access_request_id,
      otpCode: '123456',
    })
    expect(stepUpResult.step_up_token).toBeTruthy()

    const reevaluated = await requestResourceAccess({
      resourceId: 'res-finance-portal',
      stepUpToken: stepUpResult.step_up_token,
    })
    expect(reevaluated.decision).toBe('ALLOW')
    expect(reevaluated.step_up_verified).toBe(true)

    // 3. DENY flow (Confidential Documents — strict risk cap breach, never overridden by MFA)
    const denied = await requestResourceAccess({
      resourceId: 'res-confidential-docs',
      stepUpToken: stepUpResult.step_up_token,
    })
    expect(denied.decision).toBe('DENY')
    expect(denied.reasons.length).toBeGreaterThan(0)

    // Verify all decisions were recorded in Access Request History
    const history = await listAccessRequests({ page: 1, pageSize: 20 })
    expect(history.total).toBeGreaterThanOrEqual(7)

    const deniedOnly = await listAccessRequests({ decision: 'DENY', page: 1, pageSize: 20 })
    expect(deniedOnly.items.every((item) => item.decision === 'DENY')).toBe(true)
  })
})
