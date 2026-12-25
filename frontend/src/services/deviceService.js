/**
 * Live Device Trust Management API service (`/api/devices`).
 *
 * Connected directly to Prompt 04 FastAPI endpoints via centralized Axios (`./api`).
 * Never computes or overrides trust statuses or trust scores on the client;
 * backend responses are always authoritative.
 */

import api from './api'

export async function listDevices({
  search = '',
  trustStatus = '',
  osFamily = '',
  userId = '',
  sortBy = 'last_seen_at',
  sortOrder = 'desc',
  page = 1,
  pageSize = 8,
} = {}) {
  const params = {
    sort_by: sortBy,
    sort_order: sortOrder,
    page,
    page_size: pageSize,
  }
  if (search.trim()) params.search = search.trim()
  if (trustStatus && trustStatus !== 'all') params.trust_status = trustStatus
  if (osFamily && osFamily !== 'all') params.os_family = osFamily
  if (userId) params.user_id = userId

  const response = await api.get('/devices', { params })
  return response.data
}

export async function getDeviceSummaryCounts() {
  const [allRes, trustedRes, pendingRes, untrustedRes, revokedRes] = await Promise.all([
    api.get('/devices', { params: { page: 1, page_size: 1 } }),
    api.get('/devices', { params: { trust_status: 'TRUSTED', page: 1, page_size: 1 } }),
    api.get('/devices', { params: { trust_status: 'PENDING', page: 1, page_size: 1 } }),
    api.get('/devices', { params: { trust_status: 'UNTRUSTED', page: 1, page_size: 1 } }),
    api.get('/devices', { params: { trust_status: 'REVOKED', page: 1, page_size: 1 } }),
  ])

  return {
    total: allRes.data.total ?? 0,
    trusted: trustedRes.data.total ?? 0,
    pending: pendingRes.data.total ?? 0,
    untrusted: untrustedRes.data.total ?? 0,
    revoked: revokedRes.data.total ?? 0,
  }
}

export async function getDeviceById(deviceId) {
  const response = await api.get(`/devices/${encodeURIComponent(deviceId)}`)
  return response.data
}

export async function registerDevice({
  clientDeviceUuid,
  name,
  deviceType = 'Browser',
  osFamily = 'Unknown',
  osVersion = null,
  browser = null,
  networkZone = null,
}) {
  // Never submit trust_status or trust_score; backend enforces PENDING on registration.
  const payload = {
    name: name.trim(),
    device_type: deviceType,
    os_family: osFamily,
  }
  if (clientDeviceUuid) payload.client_device_uuid = clientDeviceUuid
  if (osVersion?.trim()) payload.os_version = osVersion.trim()
  if (browser?.trim()) payload.browser = browser.trim()
  if (networkZone?.trim()) payload.network_zone = networkZone.trim()

  const response = await api.post('/devices/register', payload)
  return response.data
}

export async function approveDevice(deviceId, reason = '') {
  const response = await api.post(`/devices/${encodeURIComponent(deviceId)}/approve`, {
    reason: reason.trim() || null,
  })
  return response.data
}

export async function untrustDevice(deviceId, reason = '') {
  const response = await api.post(`/devices/${encodeURIComponent(deviceId)}/untrust`, {
    reason: reason.trim() || null,
  })
  return response.data
}

export async function revokeDevice(deviceId, reason = '') {
  const response = await api.post(`/devices/${encodeURIComponent(deviceId)}/revoke`, {
    reason: reason.trim() || null,
  })
  return response.data
}

export async function sendDeviceHeartbeat(deviceId, metadata = {}) {
  const payload = {}
  if (metadata.osFamily) payload.os_family = metadata.osFamily
  if (metadata.osVersion) payload.os_version = metadata.osVersion
  if (metadata.browser) payload.browser = metadata.browser
  if (metadata.networkZone) payload.network_zone = metadata.networkZone

  const response = await api.post(`/devices/${encodeURIComponent(deviceId)}/heartbeat`, payload)
  return response.data
}
