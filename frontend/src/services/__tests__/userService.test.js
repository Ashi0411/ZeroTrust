import { beforeEach, describe, expect, it } from 'vitest'
import {
  activateUser,
  assignRoleToUser,
  createUser,
  deactivateUser,
  deleteUser,
  getMyProfile,
  getUserById,
  getUserSummaryCounts,
  listUsers,
  removeRoleFromUser,
  resetFallbackUsersStore,
  updateMyProfile,
  updateUser,
} from '../userService'

describe('User Management service (CRUD, search/filter/sort/pagination, roles, profile)', () => {
  beforeEach(() => {
    resetFallbackUsersStore()
  })

  it('computes accurate summary counts and supports search, filter, sort, and pagination', async () => {
    const counts = await getUserSummaryCounts()
    expect(counts.total).toBe(10)
    expect(counts.active).toBe(7)
    expect(counts.inactive).toBe(2)
    expect(counts.suspended).toBe(1)

    const searched = await listUsers({ search: 'mira' })
    expect(searched.total).toBe(1)
    expect(searched.items[0].email).toBe('mira.chen@abctech.com')

    const filtered = await listUsers({ role: 'Manager', status: 'ACTIVE' })
    expect(filtered.total).toBe(2)

    const paged = await listUsers({ sortBy: 'full_name', sortOrder: 'asc', page: 1, pageSize: 4 })
    expect(paged.items.length).toBe(4)
    expect(paged.total_pages).toBe(3)
    expect(paged.items[0].full_name).toBe('Alice Admin')
  })

  it('supports full Admin CRUD, activate/deactivate, IAM role assignment, and self-service profile', async () => {
    const created = await createUser({
      email: 'new.user@abctech.com',
      password: 'StrongPassword!2026',
      fullName: 'New User',
      department: 'IT',
      roleIds: ['role-employee'],
    })
    expect(created.email).toBe('new.user@abctech.com')
    expect(created.roles.map((r) => r.name)).toEqual(['Employee'])

    const fetched = await getUserById(created.id)
    expect(fetched.full_name).toBe('New User')

    const updated = await updateUser(created.id, { fullName: 'Updated User', department: 'Security' })
    expect(updated.full_name).toBe('Updated User')
    expect(updated.department).toBe('Security')

    const deactivated = await deactivateUser(created.id)
    expect(deactivated.status).toBe('INACTIVE')

    const activated = await activateUser(created.id)
    expect(activated.status).toBe('ACTIVE')

    const withRole = await assignRoleToUser(created.id, 'role-analyst')
    expect(withRole.roles.map((r) => r.name)).toEqual(['Employee', 'Security Analyst'])

    const withoutRole = await removeRoleFromUser(created.id, 'role-analyst')
    expect(withoutRole.roles.map((r) => r.name)).toEqual(['Employee'])

    expect(await deleteUser(created.id)).toBe(true)

    const profile = await getMyProfile()
    expect(profile.email).toBe('alice.admin@abctech.com')
    const savedProfile = await updateMyProfile({ fullName: 'Alice Chief Admin', department: 'Security' })
    expect(savedProfile.full_name).toBe('Alice Chief Admin')
  })
})
