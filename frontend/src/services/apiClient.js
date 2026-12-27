/**
 * Backwards-compatible wrapper around the centralized Axios client (`./api`).
 *
 * Existing services (`dashboardService`, `deviceService`, `riskService`,
 * `behaviourService`) continue calling `apiRequest(path, options)` while
 * automatically inheriting JWT attachment, `X-Device-Id`, token refresh,
 * and normalized FastAPI `ApiError` handling.
 */

import api, { ApiError } from './api'

export { ApiError }

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers, params, signal } = options
  let data = body
  if (typeof body === 'string') {
    try {
      data = JSON.parse(body)
    } catch {
      data = body
    }
  }

  const response = await api.request({
    url: path,
    method,
    data,
    headers,
    params,
    signal,
  })

  if (response.status === 204) return null
  return response.data
}
