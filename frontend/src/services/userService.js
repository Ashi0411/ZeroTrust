/**
 * User Management API service wired directly to FastAPI `/api/users` endpoints.
 *
 * Uses centralized Axios (`./api`) with relative paths (`/users/...`) so
 * `VITE_API_BASE_URL=/api` resolves cleanly without double `/api/api` prefixes.
 */

import api from './api'

export async function listUsers({
  search = '',
  role = '',
  department = '',
  status = '',
  sortBy = 'created_at',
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
  if (role && role !== 'all') params.role = role
  if (department && department !== 'all') params.department = department
  if (status && status !== 'all') params.status = status

  const response = await api.get('/users', { params })
  return response.data
}

export async function getUserSummaryCounts() {
  const [allRes, activeRes, inactiveRes, suspendedRes] = await Promise.all([
    api.get('/users', { params: { page: 1, page_size: 1 } }),
    api.get('/users', { params: { status: 'ACTIVE', page: 1, page_size: 1 } }),
    api.get('/users', { params: { status: 'INACTIVE', page: 1, page_size: 1 } }),
    api.get('/users', { params: { status: 'SUSPENDED', page: 1, page_size: 1 } }),
  ])
  return {
    total: allRes.data.total ?? 0,
    active: activeRes.data.total ?? 0,
    inactive: inactiveRes.data.total ?? 0,
    suspended: suspendedRes.data.total ?? 0,
  }
}

export async function getUserById(userId) {
  const response = await api.get(`/users/${encodeURIComponent(userId)}`)
  return response.data
}

export async function createUser({
  email,
  password,
  fullName,
  department = null,
  status = 'ACTIVE',
  roleIds = [],
}) {
  const response = await api.post('/users', {
    email: email.trim().toLowerCase(),
    password,
    full_name: fullName.trim(),
    department: department || null,
    status,
    role_ids: roleIds,
  })
  return response.data
}

export async function updateUser(userId, { fullName, department, status, password }) {
  const payload = {}
  if (fullName !== undefined) payload.full_name = fullName.trim()
  if (department !== undefined) payload.department = department || null
  if (status !== undefined) payload.status = status
  if (password) payload.password = password

  const response = await api.patch(`/users/${encodeURIComponent(userId)}`, payload)
  return response.data
}

export async function deleteUser(userId) {
  await api.delete(`/users/${encodeURIComponent(userId)}`)
  return true
}

export async function activateUser(userId) {
  const response = await api.post(`/users/${encodeURIComponent(userId)}/activate`)
  return response.data
}

export async function deactivateUser(userId) {
  const response = await api.post(`/users/${encodeURIComponent(userId)}/deactivate`)
  return response.data
}

export async function assignRoleToUser(userId, roleId) {
  const response = await api.post(`/users/${encodeURIComponent(userId)}/roles`, {
    role_id: roleId,
  })
  return response.data
}

export async function removeRoleFromUser(userId, roleId) {
  const response = await api.delete(
    `/users/${encodeURIComponent(userId)}/roles/${encodeURIComponent(roleId)}`,
  )
  return response.data
}

export async function getMyProfile() {
  const response = await api.get('/users/me/profile')
  return response.data
}

export async function updateMyProfile({ fullName, department }) {
  const payload = {}
  if (fullName !== undefined) payload.full_name = fullName.trim()
  if (department !== undefined) payload.department = department || null

  const response = await api.patch('/users/me/profile', payload)
  return response.data
}
