/**
 * Risk Assessment service abstraction.
 *
 * IMPORTANT INTEGRATION NOTES:
 * - When VITE_USE_API=true, this service delegates to FastAPI via apiClient.
 * - Backend risk scores, factor weights, policy overrides, and access decisions
 *   MUST be treated as authoritative when API integration is enabled. The
 *   frontend never performs real authorization enforcement or authoritative
 *   risk calculation.
 * - Coordinate exact FastAPI endpoint paths, query parameters, and response
 *   schemas with the backend developer before enabling VITE_USE_API=true.
 */

import { env } from '../config/env'
import {
  PROTOTYPE_RISK_FACTORS,
  riskAssessmentsMock,
  riskSnapshotMeta,
  riskTrendMock,
} from '../data/riskAssessments'
import { apiRequest } from './apiClient'

// Placeholder path pending backend API contract confirmation.
const RISK_ASSESSMENTS_PATH = '/v1/risk/assessments'

function cloneData(value) {
  return structuredClone(value)
}

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export async function listRiskAssessments({ delayMs = 180 } = {}) {
  if (env.useApi) {
    // Backend response is authoritative for scores, levels, and access decisions.
    return apiRequest(RISK_ASSESSMENTS_PATH)
  }

  if (delayMs > 0) {
    await wait(delayMs)
  }

  return {
    assessments: cloneData(riskAssessmentsMock),
    trends: cloneData(riskTrendMock),
    factorCatalog: cloneData(PROTOTYPE_RISK_FACTORS),
    generatedAt: riskSnapshotMeta.generatedAt,
    referenceNowIso: riskSnapshotMeta.referenceNowIso,
    weightsDisclaimer: riskSnapshotMeta.weightsDisclaimer,
    mfaReevaluationNote: riskSnapshotMeta.mfaReevaluationNote,
    source: 'mock',
  }
}

export async function getRiskAssessmentById(assessmentId) {
  if (env.useApi) {
    return apiRequest(`${RISK_ASSESSMENTS_PATH}/${encodeURIComponent(assessmentId)}`)
  }

  const found = riskAssessmentsMock.find((item) => item.id === assessmentId)
  if (!found) {
    throw new Error(`Risk assessment "${assessmentId}" was not found in the local dataset.`)
  }
  return cloneData(found)
}
