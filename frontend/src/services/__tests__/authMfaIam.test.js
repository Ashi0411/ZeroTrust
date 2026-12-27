import { beforeEach, describe, expect, it } from 'vitest'
import { isPasswordStrong } from '../../utils/passwordPolicy'
import {
  assignPermissionToRole,
  createRole,
  deleteRole,
  listPermissions,
  listRoles,
  removePermissionFromRole,
  resetFallbackIamStore,
  updateRole,
} from '../iamService'
import {
  disableMfa,
  getMfaStatus,
  resetFallbackMfaState,
  setupMfa,
  verifyMfaSetup,
  verifyStepUpMfa,
} from '../mfaService'

describe('Password policy, MFA, and IAM services (fallback mode)', () => {
  beforeEach(() => {
    resetFallbackIamStore()
    resetFallbackMfaState()
  })

  it('validates strong Argon2id-compatible password rules', () => {
    expect(isPasswordStrong('weak')).toBe(false)
    expect(isPasswordStrong('alllower123!')).toBe(false)
    expect(isPasswordStrong('NoSpecialChar1')).toBe(false)
    expect(isPasswordStrong('StrongPass!2026')).toBe(true)
  })

  it('supports MFA enrollment, verification, recovery codes, step-up, and disable', async () => {
    const initial = await getMfaStatus()
    expect(initial.mfa_enabled).toBe(false)

    const enrollment = await setupMfa()
    expect(enrollment.secret).toBeTruthy()
    expect(enrollment.otpauth_uri).toContain('otpauth://totp/')

    const verified = await verifyMfaSetup({ otpCode: '123456' })
    expect(verified.mfa_enabled).toBe(true)
    expect(verified.recovery_codes.length).toBeGreaterThanOrEqual(8)

    const stepUp = await verifyStepUpMfa({ otpCode: '654321' })
    expect(stepUp.step_up_token).toBeTruthy()

    const disabled = await disableMfa({ password: 'StrongPass!2026', otpCode: '123456' })
    expect(disabled.mfa_enabled).toBe(false)
  })

  it('supports IAM role CRUD, system role protection, and permission toggles', async () => {
    const roles = await listRoles()
    const perms = await listPermissions()
    expect(roles.length).toBe(4)
    expect(perms.length).toBeGreaterThanOrEqual(10)

    const created = await createRole({ name: 'Auditor', description: 'Read-only audit access' })
    expect(created.name).toBe('Auditor')

    const updated = await updateRole(created.id, {
      name: 'Compliance Auditor',
      description: 'Updated description',
    })
    expect(updated.name).toBe('Compliance Auditor')

    const withPerm = await assignPermissionToRole(created.id, perms[0].id)
    expect(withPerm.permission_ids).toContain(perms[0].id)

    const withoutPerm = await removePermissionFromRole(created.id, perms[0].id)
    expect(withoutPerm.permission_ids).not.toContain(perms[0].id)

    await expect(deleteRole('role-admin')).rejects.toThrow(/System IAM roles cannot be deleted/)
    expect(await deleteRole(created.id)).toBe(true)
  })
})
