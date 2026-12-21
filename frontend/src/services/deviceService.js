/**
 * Device Trust service abstraction.
 *
 * When VITE_USE_API=true, requests are routed through apiClient to FastAPI
 * endpoints under /v1/devices. When VITE_USE_API is disabled (default),
 * operations run against an in-memory clone of the simulated mock dataset
 * so management actions update frontend state without backend enforcement.
 */

import { env } from '../config/env'
import { devicesMock, devicesSnapshotMeta } from '../data/devices'
import { apiRequest } from './apiClient'

const DEVICES_PATH = '/v1/devices'

let mockDevicesStore = cloneData(devicesMock)

function cloneData(value) {
  return structuredClone(value)
}

function formatUtcNow() {
  const now = new Date()
  const day = String(now.getUTCDate()).padStart(2, '0')
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const month = months[now.getUTCMonth()]
  const year = now.getUTCFullYear()
  const hours = String(now.getUTCHours()).padStart(2, '0')
  const minutes = String(now.getUTCMinutes()).padStart(2, '0')
  return `${day} ${month} ${year}, ${hours}:${minutes} UTC`
}

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function findMockDeviceIndex(deviceId) {
  const index = mockDevicesStore.findIndex((item) => item.id === deviceId)
  if (index === -1) {
    throw new Error(`Device "${deviceId}" was not found in the local inventory.`)
  }
  return index
}

function appendOperatorActivity(device, { action, outcome, detail }) {
  const entry = {
    id: `ACT-${Date.now().toString().slice(-5)}`,
    timestamp: formatUtcNow(),
    action,
    resource: 'device-trust/console',
    outcome,
    detail,
  }
  return [entry, ...(device.recentActivity ?? [])].slice(0, 8)
}

export async function listDevices({ delayMs = 180 } = {}) {
  if (env.useApi) {
    return apiRequest(DEVICES_PATH)
  }

  if (delayMs > 0) {
    await wait(delayMs)
  }

  return {
    devices: cloneData(mockDevicesStore),
    generatedAt: devicesSnapshotMeta.generatedAt,
    postureDisclaimer: devicesSnapshotMeta.postureDisclaimer,
    source: 'mock',
  }
}

export async function getDeviceById(deviceId) {
  if (env.useApi) {
    return apiRequest(`${DEVICES_PATH}/${encodeURIComponent(deviceId)}`)
  }

  const index = findMockDeviceIndex(deviceId)
  return cloneData(mockDevicesStore[index])
}

export async function approveDevice(deviceId, reason = '') {
  if (env.useApi) {
    return apiRequest(`${DEVICES_PATH}/${encodeURIComponent(deviceId)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    })
  }

  await wait(140)
  const index = findMockDeviceIndex(deviceId)
  const current = mockDevicesStore[index]
  const nextScore = current.trustScore < 85 ? Math.min(92, Math.max(85, current.trustScore + 24)) : current.trustScore

  const updated = {
    ...current,
    trustStatus: 'Trusted',
    trustScore: nextScore,
    simulatedPosture: {
      ...current.simulatedPosture,
      evaluatedAt: formatUtcNow(),
      summary: 'Approved by SOC operator in mock frontend state. Simulated baseline marked trusted.',
    },
    recentActivity: appendOperatorActivity(current, {
      action: 'Device approved by operator',
      outcome: 'ALLOW',
      detail: reason.trim() || 'Endpoint promoted to Trusted status in local preview state.',
    }),
  }

  mockDevicesStore[index] = updated
  return cloneData(updated)
}

export async function blockDevice(deviceId, reason = '') {
  if (env.useApi) {
    return apiRequest(`${DEVICES_PATH}/${encodeURIComponent(deviceId)}/block`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    })
  }

  await wait(140)
  const index = findMockDeviceIndex(deviceId)
  const current = mockDevicesStore[index]
  const nextScore = Math.min(current.trustScore, 14)

  const updated = {
    ...current,
    trustStatus: 'Blocked',
    trustScore: nextScore,
    simulatedPosture: {
      ...current.simulatedPosture,
      evaluatedAt: formatUtcNow(),
      summary: 'Blocked by SOC operator in mock frontend state. Simulated access decisions would deny.',
    },
    recentActivity: appendOperatorActivity(current, {
      action: 'Device blocked by operator',
      outcome: 'DENY',
      detail: reason.trim() || 'Endpoint quarantined and blocked in local preview state.',
    }),
  }

  mockDevicesStore[index] = updated
  return cloneData(updated)
}

export async function revokeDeviceTrust(deviceId, reason = '') {
  if (env.useApi) {
    return apiRequest(`${DEVICES_PATH}/${encodeURIComponent(deviceId)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    })
  }

  await wait(140)
  const index = findMockDeviceIndex(deviceId)
  const current = mockDevicesStore[index]
  const nextScore = Math.max(38, Math.min(current.trustScore - 35, 52))

  const updated = {
    ...current,
    trustStatus: 'Unverified',
    trustScore: nextScore,
    simulatedPosture: {
      ...current.simulatedPosture,
      evaluatedAt: formatUtcNow(),
      summary: 'Trust revoked by SOC operator in mock frontend state. Re-verification required.',
    },
    recentActivity: appendOperatorActivity(current, {
      action: 'Device trust revoked',
      outcome: 'STEP_UP',
      detail: reason.trim() || 'Trust status downgraded to Unverified pending re-approval.',
    }),
  }

  mockDevicesStore[index] = updated
  return cloneData(updated)
}

export function resetMockDevices() {
  mockDevicesStore = cloneData(devicesMock)
  return cloneData(mockDevicesStore)
}
