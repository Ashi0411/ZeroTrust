import { describe, expect, it } from 'vitest'
import { ApiError, normalizeApiPath } from '../api'
import { getOrCreateDeviceId } from '../../utils/deviceId'

describe('Centralized Axios API utilities', () => {
  it('prevents double /api prefixes and normalizes relative paths', () => {
    expect(normalizeApiPath('/auth/login')).toBe('/auth/login')
    expect(normalizeApiPath('devices')).toBe('/devices')
    expect(normalizeApiPath('/api/auth/login')).toBe('/auth/login')
    expect(normalizeApiPath('/api/devices/123/approve')).toBe('/devices/123/approve')
    expect(normalizeApiPath('https://example.com/health')).toBe('https://example.com/health')
  })

  it('constructs structured ApiError instances with status and code', () => {
    const err = new ApiError(403, 'Access denied by Zero Trust policy.', {
      code: 'ACCESS_DENIED',
      requestId: 'req-123',
    })
    expect(err.status).toBe(403)
    expect(err.code).toBe('ACCESS_DENIED')
    expect(err.requestId).toBe('req-123')
    expect(err.message).toBe('Access denied by Zero Trust policy.')
  })

  it('generates and reuses a valid device UUID', () => {
    const first = getOrCreateDeviceId()
    const second = getOrCreateDeviceId()
    expect(first).toBeTruthy()
    expect(first.length).toBeGreaterThanOrEqual(8)
    expect(second).toBe(first)
  })
})
