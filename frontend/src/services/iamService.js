/**
 * IAM (RBAC) API service targeting `/api/iam` endpoints.
 *
 * Endpoints per INTEGRATION_CONTRACT.md:
 * - GET/POST/PATCH/DELETE /iam/roles
 * - GET /iam/permissions
 * - POST/DELETE /iam/roles/{id}/permissions
 */

import api from './api'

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
  const response = await api.get('/iam/roles')
  return normalizeRolesResponse(response.data)
}

export async function listPermissions() {
  const response = await api.get('/iam/permissions')
  return normalizePermissionsResponse(response.data)
}

export async function createRole({ name, description }) {
  const response = await api.post('/iam/roles', {
    name: name.trim(),
    description: description?.trim() || null,
  })
  return normalizeRolesResponse([response.data])[0]
}

export async function updateRole(roleId, { name, description }) {
  const response = await api.patch(`/iam/roles/${encodeURIComponent(roleId)}`, {
    name: name?.trim(),
    description: description?.trim() || null,
  })
  return normalizeRolesResponse([response.data])[0]
}

export async function deleteRole(roleId) {
  await api.delete(`/iam/roles/${encodeURIComponent(roleId)}`)
  return true
}

export async function assignPermissionToRole(roleId, permissionId) {
  const response = await api.post(`/iam/roles/${encodeURIComponent(roleId)}/permissions`, {
    permission_ids: [permissionId],
  })
  return normalizeRolesResponse([response.data])[0]
}

export async function removePermissionFromRole(roleId, permissionId) {
  const response = await api.delete(
    `/iam/roles/${encodeURIComponent(roleId)}/permissions/${encodeURIComponent(permissionId)}`,
  )
  return normalizeRolesResponse([response.data])[0]
}
