/**
 * Authentication API service targeting `/api/auth` endpoints.
 *
 * Uses relative client paths (`/auth/...`) with centralized Axios (`./api`)
 * so Vite's `/api` proxy resolves cleanly without `/api/api/...` duplication.
 */

import api from './api'

export async function requestPasswordReset({ email }) {
  const response = await api.post('/auth/forgot-password', { email })
  return response.data
}

export async function confirmPasswordReset({ token, newPassword }) {
  const response = await api.post('/auth/reset-password', {
    reset_token: token,
    new_password: newPassword,
  })
  return response.data
}

export async function registerEmployeeAccount({ email, password, fullName, department }) {
  const response = await api.post('/auth/register', {
    email,
    password,
    full_name: fullName,
    department: department || null,
  })
  return response.data
}
