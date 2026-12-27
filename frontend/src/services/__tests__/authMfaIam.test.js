import { afterEach, describe, expect, it, vi } from 'vitest'
import api from '../api'
import { confirmPasswordReset, registerEmployeeAccount, requestPasswordReset } from '../authService'
import { assignPermissionToRole, createRole, listRoles, removePermissionFromRole } from '../iamService'
import { disableMfa, getMfaStatus, verifyStepUpMfa } from '../mfaService'

describe('Auth, MFA, and IAM live API service contracts', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sends canonical reset_token on password reset and returns demo_reset_token', async () => {
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { message: 'Issued', demo_reset_token: 'jwt-reset-123' },
    })

    const forgot = await requestPasswordReset({ email: 'alice@abctech.com' })
    expect(postSpy).toHaveBeenCalledWith('/auth/forgot-password', { email: 'alice@abctech.com' })
    expect(forgot.demo_reset_token).toBe('jwt-reset-123')

    postSpy.mockResolvedValueOnce({ data: { message: 'Password reset' } })
    await confirmPasswordReset({ token: 'jwt-reset-123', newPassword: 'ZeroTrust!2026User' })
    expect(postSpy).toHaveBeenCalledWith('/auth/reset-password', {
      reset_token: 'jwt-reset-123',
      new_password: 'ZeroTrust!2026User',
    })
  })

  it('registers employee account with expected snake_case fields', async () => {
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { message: 'Registered', user: { id: 'u1', email: 'emp@abctech.com', roles: ['Employee'] } },
    })

    const res = await registerEmployeeAccount({
      email: 'emp@abctech.com',
      password: 'ZeroTrust!2026User',
      fullName: 'Test Employee',
      department: 'IT',
    })
    expect(postSpy).toHaveBeenCalledWith('/auth/register', {
      email: 'emp@abctech.com',
      password: 'ZeroTrust!2026User',
      full_name: 'Test Employee',
      department: 'IT',
    })
    expect(res.user.roles).toEqual(['Employee'])
  })

  it('sends permission_ids array on IAM role permission assignment', async () => {
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { id: 'role-1', name: 'Auditor', permissions: [{ id: 'perm-1', code: 'audit:read' }] },
    })
    const delSpy = vi.spyOn(api, 'delete').mockResolvedValueOnce({
      data: { id: 'role-1', name: 'Auditor', permissions: [] },
    })
    const getSpy = vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: [{ id: 'role-1', name: 'Auditor', permissions: [{ id: 'perm-1', code: 'audit:read' }] }],
    })

    const assigned = await assignPermissionToRole('role-1', 'perm-1')
    expect(postSpy).toHaveBeenCalledWith('/iam/roles/role-1/permissions', {
      permission_ids: ['perm-1'],
    })
    expect(assigned.permission_ids).toEqual(['perm-1'])

    const removed = await removePermissionFromRole('role-1', 'perm-1')
    expect(delSpy).toHaveBeenCalledWith('/iam/roles/role-1/permissions/perm-1')
    expect(removed.permission_ids).toEqual([])

    const roles = await listRoles()
    expect(getSpy).toHaveBeenCalledWith('/iam/roles')
    expect(roles[0].permission_ids).toEqual(['perm-1'])

    postSpy.mockResolvedValueOnce({ data: { id: 'role-2', name: 'Ops', permissions: [] } })
    const created = await createRole({ name: 'Ops', description: 'Operations' })
    expect(created.name).toBe('Ops')
  })

  it('parses remaining_recovery_codes and sends only otp_code for step-up MFA', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: { mfa_enabled: true, method_type: 'TOTP', remaining_recovery_codes: 7 },
    })
    const status = await getMfaStatus()
    expect(status.remaining_recovery_codes).toBe(7)

    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { step_up_token: 'stepup-jwt', expires_in: 300 },
    })
    const stepUp = await verifyStepUpMfa({ accessRequestId: 'req-1', otpCode: '123456' })
    expect(postSpy).toHaveBeenCalledWith('/mfa/step-up', {
      otp_code: '123456',
      access_request_id: 'req-1',
    })
    expect(stepUp.step_up_token).toBe('stepup-jwt')

    await expect(verifyStepUpMfa({ otpCode: 'bad' })).rejects.toThrow(/6-digit/)

    postSpy.mockResolvedValueOnce({ data: { message: 'MFA disabled' } })
    await disableMfa({ password: 'ZeroTrust!2026User', otpCode: '654321' })
    expect(postSpy).toHaveBeenCalledWith('/mfa/disable', {
      password: 'ZeroTrust!2026User',
      otp_code: '654321',
    })
  })
})
