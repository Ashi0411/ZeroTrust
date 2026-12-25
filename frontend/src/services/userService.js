/**
 * User Management API service wired directly to Prompt 03 FastAPI endpoints (`/api/users`).
 *
 * Uses centralized Axios (`./api`) with relative paths (`/users/...`) so
 * `VITE_API_BASE_URL=/api` resolves cleanly without double `/api/api` prefixes.
 * Falls back to an isolated in-memory preview store only when `VITE_USE_API=false`.
 */

import { env } from '../config/env'
import { fallbackPermissions, fallbackRoles } from '../data/authIamFallback'
import { fallbackUsers } from '../data/usersFallback'
import api from './api'

let mockUsersStore = structuredClone(fallbackUsers)

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function nowIso() {
  return new Date().toISOString()
}

function resolveFallbackRoleSummary(roleId) {
  const found = fallbackRoles.find((r) => r.id === roleId)
  if (!found) return null
  return {
    id: found.id,
    name: found.name,
    description: found.description,
    is_system: found.is_system,
  }
}

function compareStrings(a, b) {
  return (a || '').toLowerCase().localeCompare((b || '').toLowerCase())
}

function compareDates(a, b) {
  const ta = a ? Date.parse(a) : 0
  const tb = b ? Date.parse(b) : 0
  return ta - tb
}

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
  if (env.useApi) {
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

  await wait(140)
  const query = search.trim().toLowerCase()
  const filtered = mockUsersStore.filter((user) => {
    if (status && status !== 'all' && user.status !== status) return false
    if (
      department &&
      department !== 'all' &&
      (user.department || '').toLowerCase() !== department.toLowerCase()
    ) {
      return false
    }
    if (role && role !== 'all') {
      const target = role.toLowerCase()
      const hasRole = (user.roles ?? []).some(
        (r) => r.id.toLowerCase() === target || r.name.toLowerCase() === target,
      )
      if (!hasRole) return false
    }
    if (!query) return true
    return (
      user.email.toLowerCase().includes(query) ||
      user.full_name.toLowerCase().includes(query)
    )
  })

  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0
    if (sortBy === 'full_name') cmp = compareStrings(a.full_name, b.full_name)
    else if (sortBy === 'email') cmp = compareStrings(a.email, b.email)
    else if (sortBy === 'department') cmp = compareStrings(a.department, b.department)
    else if (sortBy === 'status') cmp = compareStrings(a.status, b.status)
    else if (sortBy === 'last_login_at') cmp = compareDates(a.last_login_at, b.last_login_at)
    else if (sortBy === 'updated_at') cmp = compareDates(a.updated_at, b.updated_at)
    else cmp = compareDates(a.created_at, b.created_at)
    return sortOrder === 'asc' ? cmp : -cmp
  })

  const total = sorted.length
  const totalPages = total > 0 ? Math.ceil(total / pageSize) : 0
  const safePage = totalPages > 0 ? Math.min(page, totalPages) : 1
  const start = (safePage - 1) * pageSize
  const items = sorted.slice(start, start + pageSize)

  return {
    items: structuredClone(items),
    total,
    page: safePage,
    page_size: pageSize,
    total_pages: totalPages,
  }
}

export async function getUserSummaryCounts() {
  if (env.useApi) {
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

  return {
    total: mockUsersStore.length,
    active: mockUsersStore.filter((u) => u.status === 'ACTIVE').length,
    inactive: mockUsersStore.filter((u) => u.status === 'INACTIVE').length,
    suspended: mockUsersStore.filter((u) => u.status === 'SUSPENDED').length,
  }
}

export async function getUserById(userId) {
  if (env.useApi) {
    const response = await api.get(`/users/${encodeURIComponent(userId)}`)
    return response.data
  }

  await wait(120)
  const found = mockUsersStore.find((u) => u.id === userId)
  if (!found) throw new Error('User not found.')
  return structuredClone(found)
}

export async function createUser({
  email,
  password,
  fullName,
  department = null,
  status = 'ACTIVE',
  roleIds = [],
}) {
  if (env.useApi) {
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

  await wait(160)
  const normalizedEmail = email.trim().toLowerCase()
  if (mockUsersStore.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    throw new Error('A user with this email address already exists.')
  }
  const roles = roleIds.map(resolveFallbackRoleSummary).filter(Boolean)
  const ts = nowIso()
  const created = {
    id: `usr-${Date.now()}`,
    email: normalizedEmail,
    full_name: fullName.trim(),
    department: department || null,
    status,
    mfa_enabled: false,
    failed_login_attempts: 0,
    locked_until: null,
    last_login_at: null,
    created_at: ts,
    updated_at: ts,
    roles,
  }
  mockUsersStore = [created, ...mockUsersStore]
  return structuredClone(created)
}

export async function updateUser(userId, { fullName, department, status, password }) {
  const payload = {}
  if (fullName !== undefined) payload.full_name = fullName.trim()
  if (department !== undefined) payload.department = department || null
  if (status !== undefined) payload.status = status
  if (password) payload.password = password

  if (env.useApi) {
    const response = await api.patch(`/users/${encodeURIComponent(userId)}`, payload)
    return response.data
  }

  await wait(150)
  const idx = mockUsersStore.findIndex((u) => u.id === userId)
  if (idx === -1) throw new Error('User not found.')
  const current = mockUsersStore[idx]
  const updated = {
    ...current,
    ...(payload.full_name !== undefined ? { full_name: payload.full_name } : {}),
    ...(payload.department !== undefined ? { department: payload.department } : {}),
    ...(payload.status !== undefined
      ? {
          status: payload.status,
          ...(payload.status === 'ACTIVE'
            ? { failed_login_attempts: 0, locked_until: null }
            : {}),
        }
      : {}),
    updated_at: nowIso(),
  }
  mockUsersStore[idx] = updated
  return structuredClone(updated)
}

export async function deleteUser(userId) {
  if (env.useApi) {
    await api.delete(`/users/${encodeURIComponent(userId)}`)
    return true
  }

  await wait(140)
  const exists = mockUsersStore.some((u) => u.id === userId)
  if (!exists) throw new Error('User not found.')
  mockUsersStore = mockUsersStore.filter((u) => u.id !== userId)
  return true
}

export async function activateUser(userId) {
  if (env.useApi) {
    const response = await api.post(`/users/${encodeURIComponent(userId)}/activate`)
    return response.data
  }

  await wait(140)
  const idx = mockUsersStore.findIndex((u) => u.id === userId)
  if (idx === -1) throw new Error('User not found.')
  mockUsersStore[idx] = {
    ...mockUsersStore[idx],
    status: 'ACTIVE',
    failed_login_attempts: 0,
    locked_until: null,
    updated_at: nowIso(),
  }
  return structuredClone(mockUsersStore[idx])
}

export async function deactivateUser(userId) {
  if (env.useApi) {
    const response = await api.post(`/users/${encodeURIComponent(userId)}/deactivate`)
    return response.data
  }

  await wait(140)
  const idx = mockUsersStore.findIndex((u) => u.id === userId)
  if (idx === -1) throw new Error('User not found.')
  mockUsersStore[idx] = {
    ...mockUsersStore[idx],
    status: 'INACTIVE',
    updated_at: nowIso(),
  }
  return structuredClone(mockUsersStore[idx])
}

export async function assignRoleToUser(userId, roleId, roleCatalog = null) {
  if (env.useApi) {
    const response = await api.post(`/users/${encodeURIComponent(userId)}/roles`, {
      role_id: roleId,
    })
    return response.data
  }

  await wait(120)
  const idx = mockUsersStore.findIndex((u) => u.id === userId)
  if (idx === -1) throw new Error('User not found.')
  const current = mockUsersStore[idx]
  if ((current.roles ?? []).some((r) => r.id === roleId)) {
    throw new Error('User already holds the specified IAM role.')
  }
  const roleObj =
    roleCatalog?.find((r) => r.id === roleId) || resolveFallbackRoleSummary(roleId)
  if (!roleObj) throw new Error('IAM role not found.')

  mockUsersStore[idx] = {
    ...current,
    roles: [
      ...(current.roles ?? []),
      {
        id: roleObj.id,
        name: roleObj.name,
        description: roleObj.description ?? null,
        is_system: Boolean(roleObj.is_system),
      },
    ],
    updated_at: nowIso(),
  }
  return structuredClone(mockUsersStore[idx])
}

export async function removeRoleFromUser(userId, roleId) {
  if (env.useApi) {
    const response = await api.delete(
      `/users/${encodeURIComponent(userId)}/roles/${encodeURIComponent(roleId)}`,
    )
    return response.data
  }

  await wait(120)
  const idx = mockUsersStore.findIndex((u) => u.id === userId)
  if (idx === -1) throw new Error('User not found.')
  const current = mockUsersStore[idx]
  if (!(current.roles ?? []).some((r) => r.id === roleId)) {
    throw new Error('User does not hold the specified IAM role.')
  }
  mockUsersStore[idx] = {
    ...current,
    roles: current.roles.filter((r) => r.id !== roleId),
    updated_at: nowIso(),
  }
  return structuredClone(mockUsersStore[idx])
}

export async function getMyProfile() {
  if (env.useApi) {
    const response = await api.get('/users/me/profile')
    return response.data
  }

  await wait(120)
  const admin = mockUsersStore[0]
  return {
    id: admin.id,
    email: admin.email,
    full_name: admin.full_name,
    department: admin.department,
    status: admin.status,
    mfa_enabled: admin.mfa_enabled,
    last_login_at: admin.last_login_at,
    created_at: admin.created_at,
    updated_at: admin.updated_at,
    roles: structuredClone(admin.roles),
    permissions: fallbackPermissions.map((p) => p.code),
  }
}

export async function updateMyProfile({ fullName, department }) {
  const payload = {}
  if (fullName !== undefined) payload.full_name = fullName.trim()
  if (department !== undefined) payload.department = department || null

  if (env.useApi) {
    const response = await api.patch('/users/me/profile', payload)
    return response.data
  }

  await wait(140)
  mockUsersStore[0] = {
    ...mockUsersStore[0],
    ...(payload.full_name !== undefined ? { full_name: payload.full_name } : {}),
    ...(payload.department !== undefined ? { department: payload.department } : {}),
    updated_at: nowIso(),
  }
  return getMyProfile()
}

export function resetFallbackUsersStore() {
  mockUsersStore = structuredClone(fallbackUsers)
}
