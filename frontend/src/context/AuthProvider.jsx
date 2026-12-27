import { useCallback, useEffect, useMemo, useState } from 'react'
import api, { setApiEventHandlers } from '../services/api'
import {
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from '../utils/authStorage'
import { AuthContext } from './authContext'

function normalizeRoles(rawRoles) {
  if (!Array.isArray(rawRoles)) return []
  return rawRoles
    .map((role) => (typeof role === 'string' ? role : role?.name))
    .filter(Boolean)
}

function normalizeUserPayload(payload, extras = {}) {
  if (!payload) return null
  const rawUser = payload.user ?? payload
  const roles = normalizeRoles(rawUser.roles)
  const permissions = Array.isArray(rawUser.permissions) ? rawUser.permissions : []
  return {
    id: rawUser.id,
    email: rawUser.email,
    full_name: rawUser.full_name ?? rawUser.fullName ?? rawUser.name ?? rawUser.email,
    department: rawUser.department ?? null,
    status: rawUser.status ?? 'ACTIVE',
    mfa_enabled: Boolean(rawUser.mfa_enabled ?? rawUser.mfaEnabled),
    roles,
    permissions,
    session_id: extras.session_id ?? payload.session_id ?? null,
    mfa_verified: Boolean(extras.mfa_verified ?? payload.mfa_verified ?? false),
    isPreview: false,
  }
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(() => Boolean(getAccessToken()))
  const [authError, setAuthError] = useState(null)

  const refreshProfile = useCallback(async () => {
    const response = await api.get('/auth/me')
    const data = response.data ?? {}
    const normalized = normalizeUserPayload(data.user ?? data, {
      session_id: data.session_id,
      mfa_verified: data.mfa_verified,
    })
    setUser(normalized)
    setAuthError(null)
    return normalized
  }, [])

  useEffect(() => {
    setApiEventHandlers({
      onUnauthorized: (err) => {
        setUser(null)
        setAuthError(err?.message || 'Session expired. Please sign in again.')
      },
    })

    return () => {
      setApiEventHandlers({ onUnauthorized: null, onForbidden: null })
    }
  }, [])

  useEffect(() => {
    if (!getAccessToken()) return undefined

    let active = true
    api
      .get('/auth/me')
      .then((response) => {
        if (!active) return
        const data = response.data ?? {}
        setUser(
          normalizeUserPayload(data.user ?? data, {
            session_id: data.session_id,
            mfa_verified: data.mfa_verified,
          }),
        )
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
    async ({ mfaToken, otpCode = '', recoveryCode = '' }) => {
      setAuthError(null)
      const payload = { mfa_token: mfaToken }
      if (otpCode.trim()) payload.otp_code = otpCode.trim()
      if (recoveryCode.trim()) payload.recovery_code = recoveryCode.trim()

      const response = await api.post('/mfa/verify-login', payload)
      const data = response.data ?? {}
      setAuthTokens({
        accessToken: data.access_token ?? data.accessToken,
        refreshToken: data.refresh_token ?? data.refreshToken,
      })
      const hydrated = data.user
        ? normalizeUserPayload(data.user, { mfa_verified: true })
        : await refreshProfile()
      setUser(hydrated)
      return hydrated
    },
    [refreshProfile],
  )

  const setMfaEnabledState = useCallback((enabled) => {
    setUser((current) => (current ? { ...current, mfa_enabled: Boolean(enabled) } : current))
  }, [])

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
    if (getAccessToken() || refreshToken) {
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

  const hasRole = useCallback((roleName) => hasAnyRole(roleName), [hasAnyRole])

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
      sessionId: user?.session_id ?? null,
      mfaVerified: Boolean(user?.mfa_verified),
      isAuthenticated: Boolean(user),
      isPreviewMode: false,
      isLoading,
      authError,
      setAuthError,
      setMfaEnabledState,
      login,
      completeMfaLogin,
      register,
      logout,
      refreshProfile,
      hasRole,
      hasAnyRole,
      hasPermission,
    }),
    [
      user,
      isLoading,
      authError,
      setMfaEnabledState,
      login,
      completeMfaLogin,
      register,
      logout,
      refreshProfile,
      hasRole,
      hasAnyRole,
      hasPermission,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
