/**
 * MFA & Step-Up MFA API service targeting Minal's `/api/mfa` endpoints.
 *
 * Endpoints per INTEGRATION_CONTRACT.md:
 * - GET  /mfa/status
 * - POST /mfa/setup
 * - POST /mfa/verify-setup
 * - POST /mfa/verify-login
 * - POST /mfa/step-up
 * - POST /mfa/disable
 */

import { env } from '../config/env'
import { fallbackMfaSetupPayload, fallbackRecoveryCodes } from '../data/authIamFallback'
import { setStepUpToken } from '../utils/authStorage'
import api from './api'

let mockMfaEnabled = false
let mockRemainingRecoveryCodes = fallbackRecoveryCodes.length

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function getMfaStatus() {
  if (env.useApi) {
    const response = await api.get('/mfa/status')
    return response.data
  }

  await wait(140)
  return {
    mfa_enabled: mockMfaEnabled,
    method_type: mockMfaEnabled ? 'TOTP' : null,
    recovery_codes_remaining: mockMfaEnabled ? mockRemainingRecoveryCodes : 0,
    source: 'fallback_mock',
  }
}

export async function setupMfa() {
  if (env.useApi) {
    const response = await api.post('/mfa/setup')
    return response.data
  }

  await wait(180)
  return {
    ...fallbackMfaSetupPayload,
    source: 'fallback_mock',
  }
}

export async function verifyMfaSetup({ otpCode }) {
  if (env.useApi) {
    const response = await api.post('/mfa/verify-setup', { otp_code: otpCode })
    return response.data
  }

  await wait(180)
  if (!/^\d{6}$/.test(otpCode.trim())) {
    throw new Error('Enter a valid 6-digit authenticator code.')
  }
  mockMfaEnabled = true
  mockRemainingRecoveryCodes = fallbackRecoveryCodes.length
  return {
    mfa_enabled: true,
    recovery_codes: [...fallbackRecoveryCodes],
    source: 'fallback_mock',
  }
}

export async function verifyStepUpMfa({ accessRequestId = null, otpCode = '', recoveryCode = '' }) {
  const payload = {}
  if (accessRequestId) payload.access_request_id = accessRequestId
  if (otpCode.trim()) payload.otp_code = otpCode.trim()
  if (recoveryCode.trim()) payload.recovery_code = recoveryCode.trim()

  if (env.useApi) {
    const response = await api.post('/mfa/step-up', payload)
    const data = response.data ?? {}
    if (data.step_up_token) {
      setStepUpToken(data.step_up_token)
    }
    return data
  }

  await wait(180)
  if (!payload.otp_code && !payload.recovery_code) {
    throw new Error('Enter a 6-digit TOTP code or recovery code.')
  }
  if (payload.otp_code && !/^\d{6}$/.test(payload.otp_code)) {
    throw new Error('Authenticator code must be 6 digits.')
  }
  const token = `preview-stepup-${Date.now()}`
  setStepUpToken(token)
  return {
    step_up_token: token,
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    source: 'fallback_mock',
  }
}

export async function disableMfa({ password, otpCode }) {
  if (env.useApi) {
    const response = await api.post('/mfa/disable', {
      password,
      otp_code: otpCode,
    })
    return response.data
  }

  await wait(180)
  if (!password || !/^\d{6}$/.test(otpCode.trim())) {
    throw new Error('Current password and a valid 6-digit TOTP code are required.')
  }
  mockMfaEnabled = false
  mockRemainingRecoveryCodes = 0
  return {
    mfa_enabled: false,
    source: 'fallback_mock',
  }
}

export function resetFallbackMfaState() {
  mockMfaEnabled = false
  mockRemainingRecoveryCodes = fallbackRecoveryCodes.length
}
