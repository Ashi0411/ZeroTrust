/**
 * User Behaviour Analytics (UBA / UEBA) service abstraction.
 *
 * When VITE_USE_API=true, requests are forwarded via apiClient to FastAPI
 * endpoints under /v1/behaviour. When VITE_USE_API is disabled (default),
 * reads and investigation status actions run against an in-memory clone of
 * simulated mock data — no real ML or backend anomaly detection is performed.
 */

import { env } from '../config/env'
import {
  activityCategoriesMock,
  activityDistributionMock,
  anomaliesMock,
  anomalyTrendsMock,
  behaviourSnapshotMeta,
  hourlyLoginActivityMock,
  loginActivityTrendsMock,
} from '../data/behaviourAnalytics'
import { apiRequest } from './apiClient'

// Placeholder paths pending backend API contract alignment.
const BEHAVIOUR_PATH = '/v1/behaviour'

let mockAnomaliesStore = cloneData(anomaliesMock)

function cloneData(value) {
  return structuredClone(value)
}

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function formatUtcTime() {
  const now = new Date()
  const hh = String(now.getUTCHours()).padStart(2, '0')
  const mm = String(now.getUTCMinutes()).padStart(2, '0')
  const ss = String(now.getUTCSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss} UTC`
}

function findAnomalyIndex(anomalyId) {
  const index = mockAnomaliesStore.findIndex((item) => item.id === anomalyId)
  if (index === -1) {
    throw new Error(`Anomaly "${anomalyId}" was not found in the local UEBA dataset.`)
  }
  return index
}

function applyMockStatusChange(anomalyId, nextStatus, eventTitle, defaultDetail, note = '') {
  const index = findAnomalyIndex(anomalyId)
  const current = mockAnomaliesStore[index]
  const entry = {
    time: formatUtcTime(),
    event: eventTitle,
    detail: note.trim() || defaultDetail,
  }
  const updated = {
    ...current,
    investigationStatus: nextStatus,
    timeline: [entry, ...(current.timeline ?? [])].slice(0, 10),
  }
  mockAnomaliesStore[index] = updated
  return cloneData(updated)
}

export async function listBehaviourAnalytics({ delayMs = 180 } = {}) {
  if (env.useApi) {
    return apiRequest(`${BEHAVIOUR_PATH}/overview`)
  }

  if (delayMs > 0) {
    await wait(delayMs)
  }

  return {
    anomalies: cloneData(mockAnomaliesStore),
    loginTrends: cloneData(loginActivityTrendsMock),
    hourlyActivity: cloneData(hourlyLoginActivityMock),
    activityDistribution: cloneData(activityDistributionMock),
    activityCategories: cloneData(activityCategoriesMock),
    anomalyTrends: cloneData(anomalyTrendsMock),
    monitoredUsersCount: behaviourSnapshotMeta.monitoredUsersCount,
    generatedAt: behaviourSnapshotMeta.generatedAt,
    disclaimer: behaviourSnapshotMeta.disclaimer,
    source: 'mock',
  }
}

export async function getAnomalyById(anomalyId) {
  if (env.useApi) {
    return apiRequest(`${BEHAVIOUR_PATH}/anomalies/${encodeURIComponent(anomalyId)}`)
  }

  const index = findAnomalyIndex(anomalyId)
  return cloneData(mockAnomaliesStore[index])
}

export async function markAnomalyInvestigating(anomalyId, note = '') {
  if (env.useApi) {
    return apiRequest(`${BEHAVIOUR_PATH}/anomalies/${encodeURIComponent(anomalyId)}/investigate`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })
  }

  await wait(140)
  return applyMockStatusChange(
    anomalyId,
    'Investigating',
    'Marked as Investigating by SOC operator',
    'Anomaly moved into active investigation queue (mock state).',
    note,
  )
}

export async function markAnomalyReviewed(anomalyId, note = '') {
  if (env.useApi) {
    return apiRequest(`${BEHAVIOUR_PATH}/anomalies/${encodeURIComponent(anomalyId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })
  }

  await wait(140)
  return applyMockStatusChange(
    anomalyId,
    'Reviewed',
    'Marked as Reviewed by SOC operator',
    'Analyst completed initial behavioural baseline review (mock state).',
    note,
  )
}

export async function resolveAnomaly(anomalyId, note = '') {
  if (env.useApi) {
    return apiRequest(`${BEHAVIOUR_PATH}/anomalies/${encodeURIComponent(anomalyId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })
  }

  await wait(140)
  return applyMockStatusChange(
    anomalyId,
    'Resolved',
    'Anomaly resolved by SOC operator',
    'Case closed and documented in local mock UEBA state.',
    note,
  )
}

export function resetMockBehaviourData() {
  mockAnomaliesStore = cloneData(anomaliesMock)
  return cloneData(mockAnomaliesStore)
}
