import {
  Check,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import RoleFormModal from '../components/iam/RoleFormModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import DataTable from '../components/ui/DataTable'
import Panel from '../components/ui/Panel'
import StatCard from '../components/ui/StatCard'
import { ErrorState, LoadingState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import { env } from '../config/env'
import { useToast } from '../hooks/useToast'
import {
  assignPermissionToRole,
  createRole,
  deleteRole,
  listPermissions,
  listRoles,
  removePermissionFromRole,
  updateRole,
} from '../services/iamService'
import { cx } from '../utils/cx'

export default function IamManagementPage() {
  const { notify } = useToast()

  const [roles, setRoles] = useState([])
  const [permissions, setPermissions] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [selectedRoleId, setSelectedRoleId] = useState(null)
  const [permSearch, setPermSearch] = useState('')
  const [catalogSearch, setCatalogSearch] = useState('')

  const [roleModalState, setRoleModalState] = useState({ open: false, role: null })
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [busy, setBusy] = useState(false)
  const [togglingPermId, setTogglingPermId] = useState(null)

  const loadIamData = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [fetchedRoles, fetchedPerms] = await Promise.all([listRoles(), listPermissions()])
      setRoles(fetchedRoles)
      setPermissions(fetchedPerms)
      setSelectedRoleId((current) => {
        if (current && fetchedRoles.some((r) => r.id === current)) return current
        return fetchedRoles[0]?.id ?? null
      })
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load IAM roles and permissions.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([listRoles(), listPermissions()])
      .then(([fetchedRoles, fetchedPerms]) => {
        if (!active) return
        setRoles(fetchedRoles)
        setPermissions(fetchedPerms)
        setSelectedRoleId(fetchedRoles[0]?.id ?? null)
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load IAM roles and permissions.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  )

  const groupedPermissions = useMemo(() => {
    const query = permSearch.trim().toLowerCase()
    const filtered = permissions.filter((perm) => {
      if (!query) return true
      return (
        perm.code.toLowerCase().includes(query) ||
        perm.resource_type.toLowerCase().includes(query) ||
        (perm.description || '').toLowerCase().includes(query)
      )
    })

    const map = new Map()
    for (const perm of filtered) {
      const key = perm.resource_type || 'general'
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(perm)
    }
    return Array.from(map.entries())
  }, [permissions, permSearch])

  const filteredCatalog = useMemo(() => {
    const query = catalogSearch.trim().toLowerCase()
    if (!query) return permissions
    return permissions.filter(
      (perm) =>
        perm.code.toLowerCase().includes(query) ||
        perm.resource_type.toLowerCase().includes(query) ||
        perm.action.toLowerCase().includes(query) ||
        (perm.description || '').toLowerCase().includes(query),
    )
  }, [permissions, catalogSearch])

  async function handleSaveRole(formValues) {
    setBusy(true)
    try {
      if (roleModalState.role) {
        const updated = await updateRole(roleModalState.role.id, formValues)
        setRoles((current) => current.map((r) => (r.id === updated.id ? updated : r)))
        notify({
          tone: 'success',
          title: 'Role updated',
          message: `Updated IAM role "${updated.name}".`,
        })
      } else {
        const created = await createRole(formValues)
        setRoles((current) => [...current, created])
        setSelectedRoleId(created.id)
        notify({
          tone: 'success',
          title: 'Role created',
          message: `Created IAM role "${created.name}".`,
        })
      }
      setRoleModalState({ open: false, role: null })
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await deleteRole(deleteTarget.id)
      const remaining = roles.filter((r) => r.id !== deleteTarget.id)
      setRoles(remaining)
      if (selectedRoleId === deleteTarget.id) {
        setSelectedRoleId(remaining[0]?.id ?? null)
      }
      notify({
        tone: 'success',
        title: 'Role deleted',
        message: `Removed IAM role "${deleteTarget.name}".`,
      })
      setDeleteTarget(null)
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Delete failed',
        message: err instanceof Error ? err.message : 'Unable to delete role.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleTogglePermission(perm) {
    if (!selectedRole) return
    const assigned = (selectedRole.permission_ids ?? []).includes(perm.id)
    setTogglingPermId(perm.id)
    try {
      const updated = assigned
        ? await removePermissionFromRole(selectedRole.id, perm.id)
        : await assignPermissionToRole(selectedRole.id, perm.id)
      setRoles((current) => current.map((r) => (r.id === updated.id ? updated : r)))
      notify({
        tone: 'success',
        title: assigned ? 'Permission revoked' : 'Permission granted',
        message: `${perm.code} ${assigned ? 'removed from' : 'assigned to'} ${selectedRole.name}.`,
      })
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Unable to update role permissions.',
      })
    } finally {
      setTogglingPermId(null)
    }
  }

  if (loading) {
    return <LoadingState title="Loading IAM roles and permissions…" />
  }

  if (loadError) {
    return <ErrorState title="IAM console unavailable" message={loadError} onRetry={loadIamData} />
  }

  const totalAssignments = roles.reduce((sum, r) => sum + (r.permission_ids?.length ?? 0), 0)
  const systemRoleCount = roles.filter((r) => r.is_system).length

  const metrics = [
    {
      id: 'roles',
      label: 'Total IAM Roles',
      value: String(roles.length),
      detail: `${systemRoleCount} built-in · ${roles.length - systemRoleCount} custom`,
      icon: 'trusted',
      tone: 'cyan',
    },
    {
      id: 'perms',
      label: 'Permission Catalog',
      value: String(permissions.length),
      detail: 'Fine-grained RBAC capability codes',
      icon: 'assessments',
      tone: 'violet',
    },
    {
      id: 'mappings',
      label: 'Role-Permission Mappings',
      value: String(totalAssignments),
      detail: 'Active grants evaluated by Central PDP',
      icon: 'users',
      tone: 'emerald',
    },
  ]

  const catalogColumns = [
    { key: 'code', label: 'Permission Code', mono: true },
    {
      key: 'resource_type',
      label: 'Domain',
      render: (row) => <StatusBadge value={row.resource_type} />,
    },
    { key: 'action', label: 'Action', mono: true },
    { key: 'description', label: 'Description' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-faint">
          <span className="mr-2 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
            {env.useApi ? 'Live' : 'Fallback Mock'}
          </span>
          Role-Based Access Control (RBAC) definitions &amp; permission assignments (`/api/iam`)
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadIamData}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setRoleModalState({ open: true, role: null })}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-semibold text-navy-950 hover:bg-cyan-300"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Create role
          </button>
        </div>
      </div>

      {/* IAM Overview KPIs */}
      <section aria-label="IAM overview" className="grid gap-4 sm:grid-cols-3">
        {metrics.map((metric) => (
          <StatCard key={metric.id} metric={metric} />
        ))}
      </section>

      {/* Split Workspace: Roles List + Role-Permission Assignment */}
      <section className="grid gap-4 xl:grid-cols-12">
        <Panel
          className="xl:col-span-5"
          title="IAM Roles"
          description="Select a role to manage its granted permissions."
        >
          <ul className="space-y-2">
            {roles.map((role) => {
              const selected = role.id === selectedRoleId
              const permCount = role.permission_ids?.length ?? 0
              return (
                <li key={role.id}>
                  <div
                    className={cx(
                      'flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors',
                      selected
                        ? 'border-cyan-400/50 bg-navy-850'
                        : 'border-line bg-navy-950/60 hover:border-line-strong',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedRoleId(role.id)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <ShieldCheck
                          className={cx(
                            'size-4 shrink-0',
                            selected ? 'text-cyan-300' : 'text-faint',
                          )}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-ink">{role.name}</span>
                        {role.is_system && (
                          <span className="inline-flex items-center gap-1 rounded border border-line bg-navy-900 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-faint">
                            <Lock className="size-2.5" aria-hidden="true" />
                            System
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-5 text-muted">
                        {role.description || 'No description provided.'}
                      </p>
                      <p className="mt-2 font-mono text-[11px] text-faint">
                        {permCount} permission{permCount === 1 ? '' : 's'} granted
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setRoleModalState({ open: true, role })}
                        aria-label={`Edit ${role.name}`}
                        title={`Edit ${role.name}`}
                        className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-navy-800 hover:text-ink"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={role.is_system}
                        onClick={() => setDeleteTarget(role)}
                        aria-label={
                          role.is_system
                            ? `${role.name} is a protected system role`
                            : `Delete ${role.name}`
                        }
                        title={
                          role.is_system
                            ? 'Built-in system roles cannot be deleted'
                            : `Delete ${role.name}`
                        }
                        className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-rose-500/15 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </Panel>

        <Panel
          className="xl:col-span-7"
          title={
            selectedRole
              ? `Permission Assignment · ${selectedRole.name}`
              : 'Role-Permission Assignment'
          }
          description="Toggle capabilities granted to the selected IAM role."
          action={
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint"
                aria-hidden="true"
              />
              <input
                type="search"
                value={permSearch}
                onChange={(event) => setPermSearch(event.target.value)}
                placeholder="Filter permissions…"
                aria-label="Filter role permissions"
                className="w-full rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-2.5 text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
              />
            </div>
          }
        >
          {selectedRole ? (
            <div className="space-y-4">
              {groupedPermissions.map(([domain, domainPerms]) => (
                <div key={domain}>
                  <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
                    {domain}
                  </p>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {domainPerms.map((perm) => {
                      const assigned = (selectedRole.permission_ids ?? []).includes(perm.id)
                      const isToggling = togglingPermId === perm.id
                      return (
                        <li key={perm.id}>
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => handleTogglePermission(perm)}
                            className={cx(
                              'flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-60',
                              assigned
                                ? 'border-emerald-400/35 bg-emerald-400/[0.07]'
                                : 'border-line bg-navy-950/60 hover:border-line-strong',
                            )}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-mono text-xs font-medium text-ink">
                                {perm.code}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-4 text-faint">
                                {perm.description}
                              </p>
                            </div>
                            <span
                              className={cx(
                                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border',
                                assigned
                                  ? 'border-emerald-400 bg-emerald-400 text-navy-950'
                                  : 'border-line bg-navy-900 text-transparent',
                              )}
                              aria-hidden="true"
                            >
                              <Check className="size-3.5" />
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-faint">Select a role to view or modify permissions.</p>
          )}
        </Panel>
      </section>

      {/* Permission Catalog */}
      <Panel
        padded={false}
        title="IAM Permission Catalog"
        description="Canonical capability codes enforced by Minal's Central Policy Decision Point."
        action={
          <div className="relative w-full sm:w-64">
            <KeyRound
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              type="search"
              value={catalogSearch}
              onChange={(event) => setCatalogSearch(event.target.value)}
              placeholder="Search permission catalog…"
              aria-label="Search permission catalog"
              className="w-full rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-2.5 text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
          </div>
        }
      >
        <DataTable columns={catalogColumns} rows={filteredCatalog} />
      </Panel>

      <RoleFormModal
        open={roleModalState.open}
        initialRole={roleModalState.role}
        busy={busy}
        onSubmit={handleSaveRole}
        onClose={() => {
          if (!busy) setRoleModalState({ open: false, role: null })
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete IAM role "${deleteTarget.name}"?` : ''}
        description="Removing a custom IAM role detaches all of its permission grants and role assignments."
        confirmLabel="Delete role"
        tone="rose"
        busy={busy}
        details={
          deleteTarget
            ? [
                { label: 'Role', value: deleteTarget.name },
                {
                  label: 'Assigned permissions',
                  value: String(deleteTarget.permission_ids?.length ?? 0),
                },
              ]
            : []
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!busy) setDeleteTarget(null)
        }}
      />
    </div>
  )
}
