/**
 * Auth token storage helpers (access token, refresh token, short-lived step-up token).
 *
 * Uses sessionStorage with in-memory fallback so tokens survive page reloads
 * within a tab without being placed in URLs or logged.
 */

const ACCESS_TOKEN_KEY = 'zt_access_token'
const REFRESH_TOKEN_KEY = 'zt_refresh_token'
const STEP_UP_TOKEN_KEY = 'zt_step_up_token'

const memoryStore = {
  accessToken: null,
  refreshToken: null,
  stepUpToken: null,
}

function readKey(key, fallbackKey) {
  try {
    return window.sessionStorage.getItem(key) || memoryStore[fallbackKey]
  } catch {
    return memoryStore[fallbackKey]
  }
}

function writeKey(key, fallbackKey, value) {
  memoryStore[fallbackKey] = value ?? null
  try {
    if (value) {
      window.sessionStorage.setItem(key, value)
    } else {
      window.sessionStorage.removeItem(key)
    }
  } catch {
    // Fallback to in-memory store when storage is restricted.
  }
}

export function getAccessToken() {
  return readKey(ACCESS_TOKEN_KEY, 'accessToken')
}

export function getRefreshToken() {
  return readKey(REFRESH_TOKEN_KEY, 'refreshToken')
}

export function getStepUpToken() {
  return readKey(STEP_UP_TOKEN_KEY, 'stepUpToken')
}

export function setAuthTokens({ accessToken, refreshToken }) {
  if (accessToken !== undefined) {
    writeKey(ACCESS_TOKEN_KEY, 'accessToken', accessToken)
  }
  if (refreshToken !== undefined) {
    writeKey(REFRESH_TOKEN_KEY, 'refreshToken', refreshToken)
  }
}

export function setStepUpToken(token) {
  writeKey(STEP_UP_TOKEN_KEY, 'stepUpToken', token)
}

export function clearAuthTokens() {
  writeKey(ACCESS_TOKEN_KEY, 'accessToken', null)
  writeKey(REFRESH_TOKEN_KEY, 'refreshToken', null)
  writeKey(STEP_UP_TOKEN_KEY, 'stepUpToken', null)
}
