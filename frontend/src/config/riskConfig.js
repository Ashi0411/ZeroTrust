/**
 * Static UI metadata for Risk Assessment Engine.
 *
 * All risk scores, band classifications, factor triggers, and access decisions
 * are calculated authoritatively on the FastAPI backend (`/api/risk`).
 */

export const RISK_LEVELS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']

export const ACCESS_DECISIONS = ['ALLOW', 'STEP_UP_MFA', 'DENY']

export const RISK_BANDS = [
  { level: 'LOW', label: 'Low', range: '0–29', min: 0, max: 29, color: '#34d399' },
  { level: 'MEDIUM', label: 'Medium', range: '30–69', min: 30, max: 69, color: '#fbbf24' },
  { level: 'HIGH', label: 'High', range: '70–89', min: 70, max: 89, color: '#fb7185' },
  { level: 'CRITICAL', label: 'Critical', range: '90–100', min: 90, max: 100, color: '#e11d48' },
]

export const DEFAULT_MFA_REEVALUATION_NOTE =
  'Successful step-up MFA does not automatically grant access. Policies, device trust, and contextual risk signals are re-evaluated by the backend PDP before a final decision is issued.'
