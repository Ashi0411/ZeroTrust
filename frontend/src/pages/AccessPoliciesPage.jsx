import {
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import AccessSubNav from '../components/policies/AccessSubNav'
import PolicyFormModal from '../components/policies/PolicyFormModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import DataTable from '../components/ui/DataTable'
import Panel from '../components/ui/Panel'
import SegmentedControl from '../components/ui/SegmentedControl'
import { ErrorState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import { env } from '../config/env'
import { formatHoursWindow } from '../config/policyConfig'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import {
  createPolicy,
  deletePolicy,
  listPolicies,
  listResources,
  updatePolicy,
} from '../services/policyAccessService'
import { cx } from '../utils/cx'

const enabledFilterOptions = [
  { id: 'all', label: 'All' },
  { id: 'enabled', label: 'Enabled' },
  { id: 'disabled', label: 'Disabled' },
]

export default function AccessPoliciesPage() {
  const { hasRole } = useAuth()
  const { notify } = useToast()
  const isAdmin = hasRole('Admin')

  const [policies, setPolicies] = useState([])
  const [resources, setResources] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [search, setSearch] = useState('')
  const [enabledFilter, setEnabledFilter] = useState('all')
  const [refreshTick, setRefreshTick] = useState(0)

  const [formOpen, setFormOpen] = useState(false)
  const [editingPolicy, setEditingPolicy] = useState(null)
  const [deletingPolicy, setDeletingPolicy] = useState(null)
  const [busy, setBusy] = useState(false)
  const [togglingId, setTogglingId] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([listPolicies(), listResources()])
      .then(([policyList, resourceList]) => {
        if (!active) return
        setPolicies(policyList)
        setResources(resourceList)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load access policies from /api/policies.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  const resourceNameMap = useMemo(
    () => new Map(resources.map((r) => [r.id, r.name])),
    [resources],
  )

  const filteredPolicies = useMemo(() => {
    const q = search.trim().toLowerCase()
    return policies.filter((policy) => {
      if (enabledFilter === 'enabled' && !policy.is_enabled) return false
      if (enabledFilter === 'disabled' && policy.is_enabled) return false
      if (!q) return true
      const resName = policy.resource_name || resourceNameMap.get(policy.resource_id) || 'Global'
      return (
        policy.name.toLowerCase().includes(q) ||
        resName.toLowerCase().includes(q) ||
        (policy.allowed_roles ?? []).some((r) => r.toLowerCase().includes(q)) ||
        (policy.required_permission ?? '').toLowerCase().includes(q)
      )
    })
  }, [policies, search, enabledFilter, resourceNameMap])

  const enabledCount = policies.filter((p) => p.is_enabled).length
  const strictCount = policies.filter((p) => p.is_enabled && p.max_risk_score <= 35).length

  async function handleSavePolicy(values) {
    setBusy(true)
    try {
      if (editingPolicy) {
        await updatePolicy(editingPolicy.id, values)
        notify({
          tone: 'success',
          title: 'Policy updated',
          message: `"${values.name}" saved for real-time PDP evaluation.`,
        })
      } else {
        await createPolicy(values)
        notify({
          tone: 'success',
          title: 'Policy created',
          message: `"${values.name}" added to dynamic policy engine.`,
        })
      }
      setFormOpen(false)
      setEditingPolicy(null)
      triggerReload()
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleEnabled(policy) {
    setTogglingId(policy.id)
    try {
      const next = !policy.is_enabled
      await updatePolicy(policy.id, { isEnabled: next })
      notify({
        tone: next ? 'success' : 'warning',
        title: next ? 'Policy enabled' : 'Policy disabled',
        message: `"${policy.name}" is now ${next ? 'active' : 'disabled'}.`,
      })
      triggerReload()
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Toggle failed',
        message: err instanceof Error ? err.message : 'Unable to update policy state.',
      })
    } finally {
      setTogglingId(null)
    }
  }

  async function handleConfirmDelete() {
    if (!deletingPolicy) return
    setBusy(true)
    try {
      await deletePolicy(deletingPolicy.id)
      notify({
        tone: 'warning',
        title: 'Policy deleted',
        message: `"${deletingPolicy.name}" removed from dynamic access policies.`,
      })
      setDeletingPolicy(null)
      triggerReload()
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Delete failed',
        message: err instanceof Error ? err.message : 'Unable to delete access policy.',
      })
    } finally {
      setBusy(false)
    }
  }

  const columns = [
    {
      key: 'priority',
      label: 'Priority',
      render: (row) => (
        <span className="font-mono text-xs text-faint">#{row.priority}</span>
      ),
    },
    {
      key: 'name',
      label: 'Policy & Target Resource',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-ink">{row.name}</p>
          <p className="truncate font-mono text-[11px] text-cyan-300">
            {row.resource_name || resourceNameMap.get(row.resource_id) || 'Global (All Resources)'}
          </p>
        </div>
      ),
    },
    {
      key: 'allowed_roles',
      label: 'Allowed Roles',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.allowed_roles ?? []).map((role) => (
            <span
              key={role}
              className="rounded border border-line bg-navy-950 px-1.5 py-0.5 text-[10px] text-muted"
            >
              {role}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: 'min_device_trust',
      label: 'Min Device Trust',
      render: (row) => <StatusBadge value={row.min_device_trust} dot />,
    },
    {
      key: 'max_risk_score',
      label: 'Max Risk',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-xs text-ink">
          ≤ {row.max_risk_score}
          <span className="text-faint">/100</span>
        </span>
      ),
    },
    {
      key: 'hours',
      label: 'Allowed Hours',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-[11px] text-muted">
          {formatHoursWindow(row.allowed_hours_start, row.allowed_hours_end)}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'State',
      render: (row) => <StatusBadge value={row.is_enabled ? 'ACTIVE' : 'INACTIVE'} dot />,
    },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (row) => (
              <div className="flex items-center justify-end gap-1">
                <button
                  type="button"
                  disabled={togglingId === row.id}
                  title={row.is_enabled ? 'Disable policy' : 'Enable policy'}
                  aria-label={row.is_enabled ? `Disable ${row.name}` : `Enable ${row.name}`}
                  onClick={() => handleToggleEnabled(row)}
                  className={cx(
                    'flex size-8 cursor-pointer items-center justify-center rounded-lg border border-transparent transition-colors disabled:opacity-40',
                    row.is_enabled
                      ? 'text-emerald-300 hover:bg-amber-400/15 hover:text-amber-300'
                      : 'text-faint hover:bg-emerald-400/15 hover:text-emerald-300',
                  )}
                >
                  <Power className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title={`Edit ${row.name}`}
                  aria-label={`Edit ${row.name}`}
                  onClick={() => {
                    setEditingPolicy(row)
                    setFormOpen(true)
                  }}
                  className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-navy-800 hover:text-ink"
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title={`Delete ${row.name}`}
                  aria-label={`Delete ${row.name}`}
                  onClick={() => setDeletingPolicy(row)}
                  className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ]

  if (loadError && policies.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <AccessSubNav />
        <ErrorState
          title="Access policies unavailable"
          message={loadError}
          onRetry={triggerReload}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AccessSubNav />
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
              onClick={() => {
                setEditingPolicy(null)
                setFormOpen(true)
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-semibold text-navy-950 hover:bg-cyan-300"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New policy
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-faint">
        <span
          className={cx(
            'mr-2 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider',
            env.useApi
              ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300'
              : 'border-amber-400/30 bg-amber-400/10 text-amber-300',
          )}
        >
          {env.useApi ? 'Live PDP API' : 'Preview Fallback'}
        </span>
        {env.useApi
          ? 'Connected to /api/policies (Minal PDP/PEP)'
          : 'Isolated preview store until feature/auth-iam Prompt 07 merges at Checkpoint 4'}
        {!isAdmin && ' · Read-only view (Admin required to modify policies)'}
      </p>

      {/* Summary metrics */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-navy-900 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-faint">Total Policies</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink">{policies.length}</p>
        </div>
        <div className="rounded-xl border border-emerald-400/25 bg-navy-900 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-emerald-300">Active / Enabled</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink">{enabledCount}</p>
        </div>
        <div className="rounded-xl border border-cyan-400/25 bg-navy-900 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-cyan-300">
            Strict Risk Cap (≤ 35)
          </p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink">{strictCount}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-navy-900 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search policy name, resource, role, or permission…"
            aria-label="Search access policies"
            className="w-full rounded-lg border border-line bg-navy-950 py-2 pl-9 pr-9 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-faint hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <SegmentedControl
          label="Filter policies by status"
          value={enabledFilter}
          options={enabledFilterOptions}
          onChange={setEnabledFilter}
        />
      </div>

      <Panel
        padded={false}
        title="Dynamic Zero Trust Access Policies"
        description="Evaluated in priority order by the Policy Decision Point on every protected resource request."
        action={
          <span className="rounded border border-line bg-navy-950 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-faint">
            /api/policies
          </span>
        }
      >
        <DataTable
          columns={columns}
          rows={filteredPolicies}
          minWidthClass="min-w-[1040px]"
          loading={loading}
          skeletonRows={5}
          emptyState={
            <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
                <SlidersHorizontal className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-ink">No matching access policies</p>
              <p className="mt-1 text-xs text-faint">
                Adjust your search filter or create a new dynamic Zero Trust policy.
              </p>
            </div>
          }
        />
      </Panel>

      <PolicyFormModal
        open={formOpen}
        policy={editingPolicy}
        resources={resources}
        busy={busy}
        onSubmit={handleSavePolicy}
        onClose={() => {
          if (!busy) {
            setFormOpen(false)
            setEditingPolicy(null)
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingPolicy)}
        title={deletingPolicy ? `Delete policy "${deletingPolicy.name}"?` : 'Delete policy'}
        description="Deleting this policy removes it from PDP evaluation immediately."
        confirmLabel="Delete policy"
        tone="rose"
        details={
          deletingPolicy
            ? [
                { label: 'Policy', value: deletingPolicy.name },
                {
                  label: 'Target',
                  value:
                    deletingPolicy.resource_name ||
                    resourceNameMap.get(deletingPolicy.resource_id) ||
                    'Global',
                },
              ]
            : []
        }
        busy={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!busy) setDeletingPolicy(null)
        }}
      />
    </div>
  )
}
