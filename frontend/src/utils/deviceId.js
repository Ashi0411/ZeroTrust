/**
 * Persistent browser `device_id` UUID helper.
 *
 * Generates a client-side UUID once and persists it in `localStorage` under
 * `zt_device_id`. Attached via the `X-Device-Id` header on authentication,
 * access request, and protected resource calls per INTEGRATION_CONTRACT.md.
 */

export const DEVICE_ID_STORAGE_KEY = 'zt_device_id'

let fallbackMemoryId = null

function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  // RFC4122 v4 fallback for environments without crypto.randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16)
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8
    return value.toString(16)
  })
}

export function getOrCreateDeviceId() {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY)
    if (existing && existing.trim().length >= 8) {
      return existing.trim()
    }
    const created = generateUuid()
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created)
    return created
  } catch {
    if (!fallbackMemoryId) {
      fallbackMemoryId = generateUuid()
    }
    return fallbackMemoryId
  }
}

export function getDeviceClientMetadata() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const lower = ua.toLowerCase()

  let osFamily = 'Unknown'
  if (lower.includes('windows')) osFamily = 'Windows'
  else if (lower.includes('mac os') || lower.includes('macintosh')) osFamily = 'macOS'
  else if (lower.includes('android')) osFamily = 'Android'
  else if (lower.includes('iphone') || lower.includes('ipad')) osFamily = 'iOS'
  else if (lower.includes('linux')) osFamily = 'Linux'

  let browser = 'Unknown'
  if (lower.includes('edg/')) browser = 'Edge'
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Chrome'
  else if (lower.includes('firefox/')) browser = 'Firefox'
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari'

  return {
    client_device_uuid: getOrCreateDeviceId(),
    os_family: osFamily,
    browser,
    device_type: lower.includes('mobile') ? 'Mobile' : 'Browser',
  }
}
