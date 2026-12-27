import { afterEach, describe, expect, it, vi } from 'vitest'
import api from '../api'
import {
  activateUser,
  assignRoleToUser,
  createUser,
  deactivateUser,
  deleteUser,
  getMyProfile,
  listUsers,
  removeRoleFromUser,
  updateMyProfile,
} from '../userService'

describe('User Management live API service contracts', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('passes search, role, department, status, sort, and pagination params to /users', async () => {
    const getSpy = vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: { items: [], total: 0, page: 1, page_size: 8, total_pages: 0 },
    })

    await listUsers({
      search: 'alice',
      role: 'Admin',
      department: 'Security',
      status: 'ACTIVE',
      sortBy: 'email',
      sortOrder: 'asc',
      page: 2,
      pageSize: 10,
    })

    expect(getSpy).toHaveBeenCalledWith('/users', {
      params: {
        sort_by: 'email',
        sort_order: 'asc',
        page: 2,
        page_size: 10,
        search: 'alice',
        role: 'Admin',
        department: 'Security',
        status: 'ACTIVE',
      },
    })
  })

  it('handles user CRUD, status toggles, role assignment, and self profile updates', async () => {
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: { id: 'u1', status: 'ACTIVE' } })
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { id: 'u1', full_name: 'Updated' } })
    const delSpy = vi.spyOn(api, 'delete').mockResolvedValue({ data: { id: 'u1' } })
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({ data: { id: 'u1', email: 'u1@abctech.com' } })

    await createUser({
      email: 'U1@ABCTECH.COM',
      password: 'ZeroTrust!2026User',
      fullName: 'User One',
      department: 'IT',
      roleIds: ['role-1'],
    })
    expect(postSpy).toHaveBeenCalledWith('/users', {
      email: 'u1@abctech.com',
      password: 'ZeroTrust!2026User',
      full_name: 'User One',
      department: 'IT',
      status: 'ACTIVE',
      role_ids: ['role-1'],
    })

    await activateUser('u1')
    expect(postSpy).toHaveBeenCalledWith('/users/u1/activate')

    await deactivateUser('u1')
    expect(postSpy).toHaveBeenCalledWith('/users/u1/deactivate')

    await assignRoleToUser('u1', 'role-2')
    expect(postSpy).toHaveBeenCalledWith('/users/u1/roles', { role_id: 'role-2' })

    await removeRoleFromUser('u1', 'role-2')
    expect(delSpy).toHaveBeenCalledWith('/users/u1/roles/role-2')

    await getMyProfile()
    expect(getSpy).toHaveBeenCalledWith('/users/me/profile')

    await updateMyProfile({ fullName: 'Updated', department: 'Security' })
    expect(patchSpy).toHaveBeenCalledWith('/users/me/profile', {
      full_name: 'Updated',
      department: 'Security',
    })

    await deleteUser('u1')
    expect(delSpy).toHaveBeenCalledWith('/users/u1')
  })
})
