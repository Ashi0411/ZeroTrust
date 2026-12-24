/**
 * Authentication API service targeting Minal's `/api/auth` endpoints.
 *
 * Uses relative client paths (`/auth/...`) with centralized Axios (`./api`)
 * so Vite's `/api` proxy resolves cleanly without `/api/api/...` duplication.
 * Falls back to isolated local preview responses only when `VITE_USE_API` is false.
 */

import { env } from '../config/env'
import api from './api'

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function requestPasswordReset({ email }) {
  if (env.useApi) {
    const response = await api.post('/auth/forgot-password', { email })
    return response.data
  }

  await wait(180)
  return {
    message:
      'If an account exists for that email address, password reset instructions have been issued.',
    dev_reset_token: 'DEV-PREVIEW-RESET-TOKEN-2026',
    source: 'fallback_mock',
  }
}

export async function confirmPasswordReset({ token, newPassword }) {
  if (env.useApi) {
    const response = await api.post('/auth/reset-password', {
      token,
      new_password: newPassword,
    })
    return response.data
  }

  await wait(180)
  if (!token || token.trim().length < 6) {
    throw new Error('Invalid or expired password reset token.')
  }
  return {
    message: 'Password has been reset successfully. You may now sign in with your new password.',
    source: 'fallback_mock',
  }
}

export async function registerEmployeeAccount({ email, password, fullName, department }) {
  if (env.useApi) {
    const response = await api.post('/auth/register', {
      email,
      password,
      full_name: fullName,
      department: department || null,
    })
    return response.data
  }

  await wait(200)
  return {
    id: `preview-emp-${Date.now()}`,
    email: email.trim().toLowerCase(),
    full_name: fullName.trim(),
    department: department || null,
    status: 'ACTIVE',
    roles: ['Employee'],
    message: 'Employee account created with least-privilege Employee role (fallback preview).',
    source: 'fallback_mock',
  }
}
