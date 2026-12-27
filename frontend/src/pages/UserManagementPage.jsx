import { Plus, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { ErrorState } from '../components/ui/StateFeedback'
import UserFiltersBar from '../components/users/UserFiltersBar'
import UserFormModal from '../components/users/UserFormModal'
import UserRoleAssignmentModal from '../components/users/UserRoleAssignmentModal'
import UserSummaryCards from '../components/users/UserSummaryCards'
import UserTable from '../components/users/UserTable'
import { env } from '../config/env'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { listRoles } from '../services/iamService'
import {
  activateUser,
  assignRoleToUser,
  createUser,
  deactivateUser,
  deleteUser,
  getUserSummaryCounts,
  listUsers,
  removeRoleFromUser,
  updateUser,
} from '../services/userService'
import { cx } from '../utils/cx'

function getConfirmConfig(action) {
  if (!action) return null
  const { type, user } = action
  const details = [
    { label: 'User', value: user.full_name },
    { label: 'Email', value: user.email },
    { label: 'Current status', value: user.status },
  ]

  if (type === 'activate') {
    return {
      title: `Activate ${user.full_name}?`,
      description:
        'Activating this account sets status to ACTIVE and clears any failed login lockout counters.',
      confirmLabel: 'Activate user',
      tone: 'emerald',
      details: [...details, { label: 'New status', value: 'ACTIVE' }],
    }
  }

  if (type === 'deactivate') {
    return {
      title: `Deactivate ${user.full_name}?`,
      description:
        'Deactivating sets status to INACTIVE and immediately revokes all active authentication sessions.',
      confirmLabel: 'Deactivate user',
      tone: 'amber',
      details: [...details, { label: 'New status', value: 'INACTIVE' }],
    }
  }

  return {
    title: `Delete ${user.full_name}?`,
    description:
      'Permanently deletes this user account and cascades sessions and role assignments. This action cannot be undone.',
    confirmLabel: 'Delete user',
    tone: 'rose',
    details,
  }
}

export default function UserManagementPage() {
  const { user: currentUser, hasAnyRole } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const isAdmin = hasAnyRole('Admin')

  const [users, setUsers] = useState([])
  const [totalFiltered, setTotalFiltered] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [counts, setCounts] = useState(null)
  const [rolesCatalog, setRolesCatalog] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [sortBy, setSortBy] = useState('created_at')
  const [sortOrder, setSortOrder] = useState('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [refreshTick, setRefreshTick] = useState(0)

  const [formModal, setFormModal] = useState({ open: false, user: null })
  const [roleModalUserId, setRoleModalUserId] = useState(null)
  const [confirmAction, setConfirmAction] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    listRoles()
      .then((catalog) => {
        if (active) setRolesCatalog(catalog)
      })
      .catch(() => {
        // Non-fatal: role filter degrades gracefully if /api/iam/roles is unavailable.
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      listUsers({
        search,
        role: roleFilter,
        department: departmentFilter,
        status: statusFilter,
        sortBy,
        sortOrder,
        page,
        pageSize,
      }),
      getUserSummaryCounts(),
    ])
      .then(([listData, summaryCounts]) => {
        if (!active) return
        setUsers(listData.items ?? [])
        setTotalFiltered(listData.total ?? 0)
        setTotalPages(listData.total_pages ?? 0)
        setCounts(summaryCounts)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(err instanceof Error ? err.message : 'Unable to load user directory.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [search, roleFilter, departmentFilter, statusFilter, sortBy, sortOrder, page, pageSize, refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  const hasActiveFilters =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    departmentFilter !== 'all' ||
    roleFilter !== 'all'

  const roleModalUser = users.find((u) => u.id === roleModalUserId) ?? null

  function handleSortColumn(field) {
    if (sortBy === field) {
      setSortOrder((cur) => (cur === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortBy(field)
      setSortOrder('asc')
    }
    setPage(1)
  }

  function handleResetFilters() {
    setSearch('')
    setStatusFilter('all')
    setDepartmentFilter('all')
    setRoleFilter('all')
    setPage(1)
  }

  async function handleSaveUser(formPayload) {
    setBusy(true)
    try {
      if (formModal.user) {
        const updated = await updateUser(formModal.user.id, formPayload)
        notify({
          tone: 'success',
          title: 'User updated',
          message: `Saved changes for ${updated.full_name}.`,
        })
      } else {
        const created = await createUser(formPayload)
        notify({
          tone: 'success',
          title: 'User created',
          message: `Provisioned ${created.email}.`,
        })
      }
      setFormModal({ open: false, user: null })
      triggerReload()
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmAction() {
    if (!confirmAction) return
    const { type, user } = confirmAction
    setBusy(true)
    try {
      if (type === 'activate') {
        await activateUser(user.id)
        notify({ tone: 'success', title: 'Account activated', message: `${user.email} is now ACTIVE.` })
      } else if (type === 'deactivate') {
        await deactivateUser(user.id)
        notify({
          tone: 'warning',
          title: 'Account deactivated',
          message: `${user.email} is now INACTIVE and active sessions were revoked.`,
        })
      } else {
        await deleteUser(user.id)
        notify({ tone: 'success', title: 'User deleted', message: `Removed ${user.email}.` })
      }
      setConfirmAction(null)
      triggerReload()
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Action failed',
        message: err instanceof Error ? err.message : 'Unable to complete action.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleAssignRole(userId, roleId) {
    const updated = await assignRoleToUser(userId, roleId, rolesCatalog)
    setUsers((current) => current.map((u) => (u.id === updated.id ? updated : u)))
    notify({ tone: 'success', title: 'Role assigned', message: `Updated IAM roles for ${updated.full_name}.` })
  }

  async function handleRemoveRole(userId, roleId) {
    const updated = await removeRoleFromUser(userId, roleId)
    setUsers((current) => current.map((u) => (u.id === updated.id ? updated : u)))
    notify({ tone: 'success', title: 'Role removed', message: `Updated IAM roles for ${updated.full_name}.` })
  }

  const confirmConfig = getConfirmConfig(confirmAction)

  if (loadError) {
    return (
      <ErrorState
        title="User directory unavailable"
        message={loadError}
        onRetry={triggerReload}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-faint">
          <span className="mr-2 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
            {env.useApi ? 'Live' : 'Fallback Mock'}
          </span>
          Admin User Management &amp; IAM Role Assignment (`/api/users`)
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={triggerReload}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:opacity-50"
          >
            <RefreshCw className={cx('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
            Refresh
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setFormModal({ open: true, user: null })}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-semibold text-navy-950 hover:bg-cyan-300"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add user
            </button>
          )}
        </div>
      </div>

      <UserSummaryCards
        counts={counts}
        loading={loading}
        activeStatus={statusFilter}
        onSelectStatus={(next) => {
          setStatusFilter(next)
          setPage(1)
        }}
      />

      <UserFiltersBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val)
          setPage(1)
        }}
        statusFilter={statusFilter}
        onStatusChange={(val) => {
          setStatusFilter(val)
          setPage(1)
        }}
        departmentFilter={departmentFilter}
        onDepartmentChange={(val) => {
          setDepartmentFilter(val)
          setPage(1)
        }}
        roleFilter={roleFilter}
        onRoleChange={(val) => {
          setRoleFilter(val)
          setPage(1)
        }}
        rolesCatalog={rolesCatalog}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortSelect={(field, order) => {
          setSortBy(field)
          setSortOrder(order)
          setPage(1)
        }}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        totalMatched={totalFiltered}
        totalUsers={counts?.total ?? totalFiltered}
      />

      <UserTable
        users={users}
        totalFiltered={totalFiltered}
        page={page}
        totalPages={totalPages}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortColumn={handleSortColumn}
        loading={loading}
        isAdmin={isAdmin}
        currentUserId={currentUser?.id}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        onViewDetails={(row) => navigate(`/users/${row.id}`)}
        onEdit={(row) => setFormModal({ open: true, user: row })}
        onManageRoles={(row) => setRoleModalUserId(row.id)}
        onActivate={(row) => setConfirmAction({ type: 'activate', user: row })}
        onDeactivate={(row) => setConfirmAction({ type: 'deactivate', user: row })}
        onDelete={(row) => setConfirmAction({ type: 'delete', user: row })}
      />

      <UserFormModal
        open={formModal.open}
        initialUser={formModal.user}
        rolesCatalog={rolesCatalog}
        busy={busy}
        onSubmit={handleSaveUser}
        onClose={() => {
          if (!busy) setFormModal({ open: false, user: null })
        }}
      />

      <UserRoleAssignmentModal
        open={Boolean(roleModalUser)}
        user={roleModalUser}
        rolesCatalog={rolesCatalog}
        onAssignRole={handleAssignRole}
        onRemoveRole={handleRemoveRole}
        onClose={() => setRoleModalUserId(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmConfig)}
        title={confirmConfig?.title ?? ''}
        description={confirmConfig?.description ?? ''}
        confirmLabel={confirmConfig?.confirmLabel ?? 'Confirm'}
        tone={confirmConfig?.tone ?? 'amber'}
        details={confirmConfig?.details ?? []}
        busy={busy}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!busy) setConfirmAction(null)
        }}
      />
    </div>
  )
}
