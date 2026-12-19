import { env } from '../config/env'
import { dashboardMock } from '../data/dashboard'
import { apiRequest } from './apiClient'

const DASHBOARD_PATH = '/v1/dashboard'

export function readDashboardSnapshot() {
  if (env.useApi) return null
  return dashboardMock
}

export function loadDashboardSnapshot() {
  if (env.useApi) return apiRequest(DASHBOARD_PATH)
  return Promise.resolve(dashboardMock)
}
