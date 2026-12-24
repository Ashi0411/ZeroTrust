import { useCallback, useEffect, useMemo, useState } from 'react'
import { env } from '../config/env'
import { operator } from '../data/operator'
import api, { setApiEventHandlers } from '../services/api'
import {
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from '../utils/authStorage'
import { AuthContext } from './authContext'

const PREVIEW_ADMIN_USER = {
  id: 'preview-soc-admin',
  email: 'soc.admin@abctech.local',
  full_name: operator.name,
  department: operator.unit,
  status: 'ACTIVE',
  mfa_enabled: true,
  roles: ['Admin', 'Security Analyst'],
  permissions: ['*'],
  isPreview: true,
}

function normalizeRoles(rawRoles) {
  if (!Array.isArray(rawRoles)) return []
  return rawRoles
    .map((role) => (typeof role === 'string' ? role : role?.name))
    .filter(Boolean)
}

function normalizeUserPayload(payload) {
  if (!payload) return null
  const roles = normalizeRoles(payload.roles)
  const permissions = Array.isArray(payload.permissions) ? payload.permissions : []
  return {
    id: payload.id,
    email: payload.email,
    full_name: payload.full_name ?? payload.fullName ?? payload.name ?? payload.email,
    department: payload.department ?? null,
    status: payload.status ?? 'ACTIVE',
    mfa_enabled: Boolean(payload.mfa_enabled ?? payload.mfaEnabled),
    roles,
    permissions,
    isPreview: false,
  }
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (env.useApi ? null : PREVIEW_ADMIN_USER))
  const [isLoading, setIsLoading] = useState(() => Boolean(env.useApi && getAccessToken()))
  const [authError, setAuthError] = useState(null)

  const refreshProfile = useCallback(async () => {
    if (!env.useApi) {
      setUser(PREVIEW_ADMIN_USER)
      setIsLoading(false)
      return PREVIEW_ADMIN_USER
    }

    const response = await api.get('/auth/me')
    const normalized = normalizeUserPayload(response.data)
    setUser(normalized)
    setAuthError(null)
    return normalized
  }, [])

  useEffect(() => {
    setApiEventHandlers({
      onUnauthorized: (err) => {
        if (env.useApi) {
          setUser(null)
          setAuthError(err?.message || 'Session expired. Please sign in again.')
        }
      },
    })

    return () => {
      setApiEventHandlers({ onUnauthorized: null, onForbidden: null })
    }
  }, [])

  useEffect(() => {
    if (!env.useApi || !getAccessToken()) return undefined

    let active = true
    api
      .get('/auth/me')
      .then((response) => {
        if (!active) return
        setUser(normalizeUserPayload(response.data))
        setAuthError(null)
      })
      .catch(() => {
        if (!active) return
        clearAuthTokens()
        setUser(null)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const login = useCallback(
    async ({ email, password }) => {
      setAuthError(null)
      if (!env.useApi) {
        const preview = {
          ...PREVIEW_ADMIN_USER,
          email: email || PREVIEW_ADMIN_USER.email,
        }
        setUser(preview)
        return { mfaRequired: false, user: preview }
      }

      const response = await api.post('/auth/login', { email, password })
      const data = response.data ?? {}

      if (data.mfa_required) {
        return {
          mfaRequired: true,
          mfaToken: data.mfa_token ?? data.challenge_token ?? null,
          user: null,
        }
      }

      setAuthTokens({
        accessToken: data.access_token ?? data.accessToken,
        refreshToken: data.refresh_token ?? data.refreshToken,
      })
      const hydrated = data.user ? normalizeUserPayload(data.user) : await refreshProfile()
      setUser(hydrated)
      return { mfaRequired: false, user: hydrated }
    },
    [refreshProfile],
  )

  const completeMfaLogin = useCallback(
    async ({ mfaToken, otpCode }) => {
      setAuthError(null)
      const response = await api.post('/mfa/verify-login', {
        mfa_token: mfaToken,
        otp_code: otpCode,
      })
      const data = response.data ?? {}
      setAuthTokens({
        accessToken: data.access_token ?? data.accessToken,
        refreshToken: data.refresh_token ?? data.refreshToken,
      })
      const hydrated = data.user ? normalizeUserPayload(data.user) : await refreshProfile()
      setUser(hydrated)
      return hydrated
    },
    [refreshProfile],
  )

  const register = useCallback(async ({ email, password, fullName, department }) => {
    setAuthError(null)
    const response = await api.post('/auth/register', {
      email,
      password,
      full_name: fullName,
      department: department || null,
    })
    return response.data
  }, [])

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken()
    if (env.useApi && (getAccessToken() || refreshToken)) {
      try {
        await api.post('/auth/logout', refreshToken ? { refresh_token: refreshToken } : {})
      } catch {
        // Always clear local session even if server-side logout fails.
      }
    }
    clearAuthTokens()
    setUser(null)
    setAuthError(null)
  }, [])

  const hasAnyRole = useCallback(
    (...allowedRoles) => {
      if (!allowedRoles || allowedRoles.length === 0) return true
      if (!user) return false
      const normalizedAllowed = allowedRoles.flat().map((r) => r.toLowerCase())
      return (user.roles ?? []).some((role) => normalizedAllowed.includes(role.toLowerCase()))
    },
    [user],
  )

  const hasPermission = useCallback(
    (permissionCode) => {
      if (!permissionCode) return true
      if (!user) return false
      const perms = user.permissions ?? []
      return perms.includes('*') || perms.includes(permissionCode)
    },
    [user],
  )

  const value = useMemo(
    () => ({
      user,
      roles: user?.roles ?? [],
      permissions: user?.permissions ?? [],
      mfaEnabled: Boolean(user?.mfa_enabled),
      isAuthenticated: Boolean(user),
      isPreviewMode: !env.useApi,
      isLoading,
      authError,
      setAuthError,
      login,
      completeMfaLogin,
      register,
      logout,
      refreshProfile,
      hasAnyRole,
      hasPermission,
    }),
    [
      user,
      isLoading,
      authError,
      login,
      completeMfaLogin,
      register,
      logout,
      refreshProfile,
      hasAnyRole,
      hasPermission,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
