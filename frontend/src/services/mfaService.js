/**
 * MFA & Step-Up MFA API service targeting `/api/mfa` endpoints.
 *
 * Endpoints per INTEGRATION_CONTRACT.md:
 * - GET  /mfa/status
 * - POST /mfa/setup
 * - POST /mfa/verify-setup
 * - POST /mfa/verify-login
 * - POST /mfa/step-up
 * - POST /mfa/disable
 */

import { setStepUpToken } from '../utils/authStorage'
import api from './api'

export async function getMfaStatus() {
  const response = await api.get('/mfa/status')
  const data = response.data ?? {}
  return {
    ...data,
    remaining_recovery_codes: data.remaining_recovery_codes ?? 0,
  }
}

export async function setupMfa() {
  const response = await api.post('/mfa/setup')
  return response.data
}

export async function verifyMfaSetup({ otpCode }) {
  const response = await api.post('/mfa/verify-setup', { otp_code: otpCode })
  return response.data
}

export async function verifyStepUpMfa({ accessRequestId = null, otpCode = '' }) {
  const cleanedOtp = otpCode.trim()
  if (!/^\d{6}$/.test(cleanedOtp)) {
    throw new Error('Enter a valid 6-digit authenticator code.')
  }

  const payload = { otp_code: cleanedOtp }
  if (accessRequestId) payload.access_request_id = accessRequestId

  const response = await api.post('/mfa/step-up', payload)
  const data = response.data ?? {}
  if (data.step_up_token) {
    setStepUpToken(data.step_up_token)
  }
  return data
}

export async function disableMfa({ password, otpCode }) {
  const response = await api.post('/mfa/disable', {
    password,
    otp_code: otpCode,
  })
  return response.data
}
