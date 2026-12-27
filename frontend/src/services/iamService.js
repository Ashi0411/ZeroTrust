/**
 * IAM (RBAC) API service targeting Minal's `/api/iam` endpoints.
 *
 * Endpoints per INTEGRATION_CONTRACT.md:
 * - GET/POST/PATCH/DELETE /iam/roles
 * - GET /iam/permissions
 * - POST/DELETE /iam/roles/{id}/permissions
 */

import { env } from '../config/env'
import { fallbackPermissions, fallbackRoles } from '../data/authIamFallback'
import api from './api'

let mockRolesStore = structuredClone(fallbackRoles)
const mockPermissionsStore = structuredClone(fallbackPermissions)

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function normalizeRolesResponse(data) {
  const items = Array.isArray(data) ? data : (data?.items ?? [])
  return items.map((role) => ({
    ...role,
    permission_ids: Array.isArray(role.permission_ids)
      ? role.permission_ids
      : Array.isArray(role.permissions)
        ? role.permissions.map((p) => (typeof p === 'string' ? p : p.id))
        : [],
  }))
}

function normalizePermissionsResponse(data) {
  return Array.isArray(data) ? data : (data?.items ?? [])
}

export async function listRoles() {
  if (env.useApi) {
    const response = await api.get('/iam/roles')
    return normalizeRolesResponse(response.data)
  }

  await wait(140)
  return structuredClone(mockRolesStore)
}

export async function listPermissions() {
  if (env.useApi) {
    const response = await api.get('/iam/permissions')
    return normalizePermissionsResponse(response.data)
  }

  await wait(120)
  return structuredClone(mockPermissionsStore)
}

export async function createRole({ name, description }) {
  if (env.useApi) {
    const response = await api.post('/iam/roles', {
      name: name.trim(),
      description: description?.trim() || null,
    })
    return normalizeRolesResponse([response.data])[0]
  }

  await wait(150)
  const cleaned = name.trim()
  if (mockRolesStore.some((r) => r.name.toLowerCase() === cleaned.toLowerCase())) {
    throw new Error(`Role "${cleaned}" already exists.`)
  }
  const created = {
    id: `role-${Date.now()}`,
    name: cleaned,
    description: description?.trim() || null,
    is_system: false,
    permission_ids: [],
  }
  mockRolesStore = [...mockRolesStore, created]
  return structuredClone(created)
}

export async function updateRole(roleId, { name, description }) {
  if (env.useApi) {
    const response = await api.patch(`/iam/roles/${encodeURIComponent(roleId)}`, {
      name: name?.trim(),
      description: description?.trim() || null,
    })
    return normalizeRolesResponse([response.data])[0]
  }

  await wait(140)
  const index = mockRolesStore.findIndex((r) => r.id === roleId)
  if (index === -1) throw new Error('Role not found.')
  const cleaned = name?.trim() || mockRolesStore[index].name
  if (
    mockRolesStore.some(
      (r) => r.id !== roleId && r.name.toLowerCase() === cleaned.toLowerCase(),
    )
  ) {
    throw new Error(`Role "${cleaned}" already exists.`)
  }
  const updated = {
    ...mockRolesStore[index],
    name: cleaned,
    description: description?.trim() || null,
  }
  mockRolesStore[index] = updated
  return structuredClone(updated)
}

export async function deleteRole(roleId) {
  if (env.useApi) {
    await api.delete(`/iam/roles/${encodeURIComponent(roleId)}`)
    return true
  }

  await wait(140)
  const role = mockRolesStore.find((r) => r.id === roleId)
  if (!role) throw new Error('Role not found.')
  if (role.is_system) {
    throw new Error('System IAM roles cannot be deleted.')
  }
  mockRolesStore = mockRolesStore.filter((r) => r.id !== roleId)
  return true
}

export async function assignPermissionToRole(roleId, permissionId) {
  if (env.useApi) {
    const response = await api.post(`/iam/roles/${encodeURIComponent(roleId)}/permissions`, {
      permission_id: permissionId,
    })
    return normalizeRolesResponse([response.data])[0]
  }

  await wait(100)
  const index = mockRolesStore.findIndex((r) => r.id === roleId)
  if (index === -1) throw new Error('Role not found.')
  const current = mockRolesStore[index]
  if (!current.permission_ids.includes(permissionId)) {
    mockRolesStore[index] = {
      ...current,
      permission_ids: [...current.permission_ids, permissionId],
    }
  }
  return structuredClone(mockRolesStore[index])
}

export async function removePermissionFromRole(roleId, permissionId) {
  if (env.useApi) {
    const response = await api.delete(
      `/iam/roles/${encodeURIComponent(roleId)}/permissions/${encodeURIComponent(permissionId)}`,
    )
    return normalizeRolesResponse([response.data])[0]
  }

  await wait(100)
  const index = mockRolesStore.findIndex((r) => r.id === roleId)
  if (index === -1) throw new Error('Role not found.')
  const current = mockRolesStore[index]
  mockRolesStore[index] = {
    ...current,
    permission_ids: current.permission_ids.filter((id) => id !== permissionId),
  }
  return structuredClone(mockRolesStore[index])
}

export function resetFallbackIamStore() {
  mockRolesStore = structuredClone(fallbackRoles)
}
