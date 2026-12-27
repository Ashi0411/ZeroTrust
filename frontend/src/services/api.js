/**
 * Centralized Axios API client for ZeroTrust.
 *
 * - Base URL comes from `VITE_API_BASE_URL` (default `/api`, proxied by Vite to FastAPI).
 * - Normalizes relative client paths so `/auth/login` (and even accidental `/api/auth/login`)
 *   always resolves cleanly to `/api/auth/login` without double `/api/api/...` prefixes.
 * - Automatically attaches `Authorization: Bearer <token>`, persistent `X-Device-Id`,
 *   and optional `X-Step-Up-Token`.
 * - Handles single-flight refresh token rotation on 401 and normalizes FastAPI error
 *   envelopes (`{ error: { code, message, details, request_id } }`) into `ApiError`.
 */

import axios from 'axios'
import { env } from '../config/env'
import {
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  getStepUpToken,
  setAuthTokens,
} from '../utils/authStorage'
import { getOrCreateDeviceId } from '../utils/deviceId'

const AUTH_SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/mfa/verify-login',
]

export class ApiError extends Error {
  constructor(status, message, { code = 'API_ERROR', details = {}, requestId = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.requestId = requestId
  }
}

export function normalizeApiPath(rawUrl) {
  if (!rawUrl || /^https?:\/\//i.test(rawUrl)) {
    return rawUrl
  }
  const withLeadingSlash = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`
  const basePrefix = (env.apiBaseUrl || '/api').replace(/\/+$/, '')

  if (basePrefix === '/api' && (withLeadingSlash === '/api' || withLeadingSlash.startsWith('/api/'))) {
    return withLeadingSlash.slice(4) || '/'
  }
  return withLeadingSlash
}

export function toApiError(error) {
  if (error instanceof ApiError) {
    return error
  }
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0
    const body = error.response?.data
    const envelope = body?.error
    if (envelope && typeof envelope === 'object') {
      return new ApiError(status, envelope.message || error.message || 'Request failed', {
        code: envelope.code || `HTTP_${status}`,
        details: envelope.details || {},
        requestId: envelope.request_id ?? null,
      })
    }
    const detailMessage =
      typeof body?.detail === 'string'
        ? body.detail
        : error.message || `Request failed (${status || 'network error'})`
    return new ApiError(status, detailMessage, {
      code: status ? `HTTP_${status}` : 'NETWORK_ERROR',
    })
  }
  return new ApiError(0, error instanceof Error ? error.message : 'Unexpected request error', {
    code: 'UNEXPECTED_ERROR',
  })
}

let unauthorizedHandler = null
let forbiddenHandler = null

export function setApiEventHandlers({ onUnauthorized, onForbidden } = {}) {
  unauthorizedHandler = onUnauthorized ?? null
  forbiddenHandler = onForbidden ?? null
}

const normalizedBaseUrl = (env.apiBaseUrl || '/api').replace(/\/+$/, '')

export const api = axios.create({
  baseURL: normalizedBaseUrl,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

// Request interceptor: prevent `/api/api/...`, attach JWT, `X-Device-Id`, and `X-Step-Up-Token`.
api.interceptors.request.use((config) => {
  const nextConfig = config
  if (nextConfig.url) {
    nextConfig.url = normalizeApiPath(nextConfig.url)
  }

  const headers = nextConfig.headers ?? {}
  headers['X-Device-Id'] = headers['X-Device-Id'] || getOrCreateDeviceId()

  const accessToken = getAccessToken()
  if (accessToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  const stepUpToken = headers['X-Step-Up-Token'] || getStepUpToken()
  if (stepUpToken && !nextConfig.skipStepUpHeader) {
    headers['X-Step-Up-Token'] = stepUpToken
  }

  nextConfig.headers = headers
  return nextConfig
})

// Single-flight refresh token rotation queue on 401
let refreshPromise = null

function shouldSkipRefresh(url = '') {
  const path = normalizeApiPath(url)
  return AUTH_SKIP_REFRESH_PATHS.some((prefix) => path.startsWith(prefix))
}

async function performTokenRefresh() {
  const refreshToken = getRefreshToken()
  if (!refreshToken) {
    throw new ApiError(401, 'Session expired. Please sign in again.', { code: 'SESSION_EXPIRED' })
  }

  const response = await axios.post(
    `${normalizedBaseUrl}/auth/refresh`,
    { refresh_token: refreshToken },
    {
      timeout: 10000,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Device-Id': getOrCreateDeviceId(),
      },
    },
  )

  const data = response.data ?? {}
  const nextAccess = data.access_token ?? data.accessToken
  const nextRefresh = data.refresh_token ?? data.refreshToken ?? refreshToken

  if (!nextAccess) {
    throw new ApiError(401, 'Invalid token refresh response.', { code: 'INVALID_REFRESH' })
  }

  setAuthTokens({ accessToken: nextAccess, refreshToken: nextRefresh })
  return nextAccess
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config
    const status = error?.response?.status

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retried &&
      !shouldSkipRefresh(originalRequest.url) &&
      getRefreshToken()
    ) {
      originalRequest._retried = true
      try {
        if (!refreshPromise) {
          refreshPromise = performTokenRefresh().finally(() => {
            refreshPromise = null
          })
        }
        const nextAccessToken = await refreshPromise
        originalRequest.headers = originalRequest.headers ?? {}
        originalRequest.headers.Authorization = `Bearer ${nextAccessToken}`
        return api(originalRequest)
      } catch (refreshError) {
        clearAuthTokens()
        if (typeof unauthorizedHandler === 'function') {
          unauthorizedHandler(toApiError(refreshError))
        }
        return Promise.reject(toApiError(refreshError))
      }
    }

    const normalizedError = toApiError(error)

    if (status === 401 && !shouldSkipRefresh(originalRequest?.url)) {
      clearAuthTokens()
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler(normalizedError)
      }
    } else if (status === 403 && typeof forbiddenHandler === 'function') {
      forbiddenHandler(normalizedError)
    }

    return Promise.reject(normalizedError)
  },
)

export default api
