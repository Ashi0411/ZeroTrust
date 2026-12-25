import {
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import MonitoringSubNav from '../components/monitoring/MonitoringSubNav'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import DataTable from '../components/ui/DataTable'
import Panel from '../components/ui/Panel'
import SegmentedControl from '../components/ui/SegmentedControl'
import { ErrorState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import {
  ALERT_SOURCES,
  SEVERITY_LEVELS,
  formatMonitoringTimestamp,
} from '../config/monitoringConfig'
import { useToast } from '../hooks/useToast'
import {
  acknowledgeSecurityAlert,
  getAlertStatusCounts,
  listSecurityAlerts,
  resolveSecurityAlert,
} from '../services/securityService'
import { cx } from '../utils/cx'

const pageSizeOptions = [10, 20, 50]

const statusViewOptions = [
  { id: 'all', label: 'All Alerts' },
  { id: 'OPEN', label: 'Open' },
  { id: 'ACKNOWLEDGED', label: 'Acknowledged' },
  { id: 'RESOLVED', label: 'Historical (Resolved)' },
]

export default function SecurityAlertsPage() {
  const { notify } = useToast()

  const [alerts, setAlerts] = useState([])
  const [counts, setCounts] = useState(null)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [statusFilter, setStatusFilter] = useState('OPEN')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [refreshTick, setRefreshTick] = useState(0)

  const [pendingAction, setPendingAction] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      listSecurityAlerts({
        status: statusFilter,
        source: sourceFilter,
        severity: severityFilter,
        search,
        page,
        pageSize,
      }),
      getAlertStatusCounts(),
    ])
      .then(([listData, statusCounts]) => {
        if (!active) return
        setAlerts(listData.items ?? [])
        setTotal(listData.total ?? 0)
        setTotalPages(listData.total_pages ?? 0)
        setCounts(statusCounts)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load security alerts from /api/security/alerts.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [statusFilter, sourceFilter, severityFilter, search, page, pageSize, refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  async function handleConfirmAction(note) {
    if (!pendingAction) return
    const { type, alert } = pendingAction
    setActionBusy(true)
    try {
      if (type === 'acknowledge') {
        await acknowledgeSecurityAlert(alert.id, note)
        notify({
          tone: 'success',
          title: 'Alert acknowledged',
          message: `"${alert.title}" moved to ACKNOWLEDGED and logged to audit_logs.`,
        })
      } else {
        await resolveSecurityAlert(alert.id, note)
        notify({
          tone: 'success',
          title: 'Alert resolved',
          message: `"${alert.title}" moved to RESOLVED and logged to audit_logs.`,
        })
      }
      setPendingAction(null)
      triggerReload()
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Alert action failed',
        message: err instanceof Error ? err.message : 'Unable to update alert status.',
      })
    } finally {
      setActionBusy(false)
    }
  }

  const hasActiveFilters =
    sourceFilter !== 'all' || severityFilter !== 'all' || search.trim() !== ''

  function handleResetFilters() {
    setSourceFilter('all')
    setSeverityFilter('all')
    setSearch('')
    setPage(1)
  }

  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, total)

  const columns = [
    {
      key: 'created_at',
      label: 'Created (UTC)',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-[11px] text-muted">
          {formatMonitoringTimestamp(row.created_at)}
        </span>
      ),
    },
    {
      key: 'source',
      label: 'Source',
      render: (row) => <StatusBadge value={row.source} />,
    },
    {
      key: 'severity',
      label: 'Severity',
      render: (row) => <StatusBadge value={row.severity} dot />,
    },
    {
      key: 'title',
      label: 'Alert Details',
      render: (row) => (
        <div className="min-w-0 max-w-md">
          <p className="truncate text-xs font-medium text-ink">{row.title}</p>
          <p className="truncate text-[11px] text-faint" title={row.description}>
            {row.description}
          </p>
        </div>
      ),
    },
    {
      key: 'links',
      label: 'Context',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {row.related_event_id && (
            <Link
              to={`/monitoring/events?id=${encodeURIComponent(row.related_event_id)}`}
              className="inline-flex items-center gap-0.5 font-mono text-cyan-300 hover:underline"
            >
              Event
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </Link>
          )}
          {row.related_assessment_id && (
            <Link
              to={`/risk?id=${encodeURIComponent(row.related_assessment_id)}`}
              className="inline-flex items-center gap-0.5 font-mono text-cyan-300 hover:underline"
            >
              Risk
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </Link>
          )}
          {!row.related_event_id && !row.related_assessment_id && (
            <span className="font-mono text-faint">{row.user?.email ?? '—'}</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge value={row.status} dot />,
    },
    {
      key: 'actions',
      label: 'Triage',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          {row.status === 'OPEN' && (
            <button
              type="button"
              onClick={() => setPendingAction({ type: 'acknowledge', alert: row })}
              className="cursor-pointer rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-400/20"
            >
              Acknowledge
            </button>
          )}
          {row.status !== 'RESOLVED' ? (
            <button
              type="button"
              onClick={() => setPendingAction({ type: 'resolve', alert: row })}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-400/20"
            >
              <CheckCircle2 className="size-3" aria-hidden="true" />
              Resolve
            </button>
          ) : (
            <span className="font-mono text-[10px] text-faint">
              {row.resolved_at ? formatMonitoringTimestamp(row.resolved_at) : 'Closed'}
            </span>
          )}
        </div>
      ),
    },
  ]

  if (loadError && alerts.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <MonitoringSubNav />
        <ErrorState
          title="Security alerts unavailable"
          message={loadError}
          onRetry={triggerReload}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MonitoringSubNav />
        <button
          type="button"
          disabled={loading}
          onClick={triggerReload}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:opacity-50"
        >
          <RefreshCw className={cx('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Status Queue Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-line bg-navy-900 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-faint">Total Alerts</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink">{counts?.total ?? 0}</p>
        </div>
        <div className="rounded-xl border border-cyan-400/25 bg-navy-900 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-cyan-300">Open</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink">{counts?.OPEN ?? 0}</p>
        </div>
        <div className="rounded-xl border border-amber-400/25 bg-navy-900 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-amber-300">Acknowledged</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink">
            {counts?.ACKNOWLEDGED ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-400/25 bg-navy-900 px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-emerald-300">Resolved (Historical)</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink">{counts?.RESOLVED ?? 0}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-navy-900 p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <SegmentedControl
            label="Filter alert lifecycle queue"
            value={statusFilter}
            options={statusViewOptions}
            onChange={(val) => {
              setStatusFilter(val)
              setPage(1)
            }}
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search alert title or description…"
                aria-label="Search alerts"
                className="w-full rounded-lg border border-line bg-navy-950 py-1.5 pl-9 pr-8 text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setPage(1)
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-faint hover:text-ink"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="relative flex items-center">
              <Filter
                className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
                aria-hidden="true"
              />
              <select
                aria-label="Filter alerts by source"
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value)
                  setPage(1)
                }}
                className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
              >
                <option value="all">All sources</option>
                {ALERT_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <select
              aria-label="Filter alerts by severity"
              value={severityFilter}
              onChange={(e) => {
                setSeverityFilter(e.target.value)
                setPage(1)
              }}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 px-3 py-1.5 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All severities</option>
              {SEVERITY_LEVELS.map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-cyan-300 hover:bg-navy-800"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      <Panel
        padded={false}
        title="Unified Security Alerts"
        description="Active and historical alerts emitted by RISK, UBA, PDP, and AUTH modules. Every acknowledge/resolve writes to immutable audit_logs."
        action={
          <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            GET /api/security/alerts
          </span>
        }
      >
        <DataTable
          columns={columns}
          rows={alerts}
          minWidthClass="min-w-[1040px]"
          loading={loading}
          skeletonRows={6}
          emptyState={
            <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
                {statusFilter === 'OPEN' ? (
                  <ShieldCheck className="size-5 text-emerald-300" aria-hidden="true" />
                ) : (
                  <Bell className="size-5" aria-hidden="true" />
                )}
              </span>
              <p className="mt-3 text-sm font-medium text-ink">
                No {statusFilter === 'all' ? '' : statusFilter.toLowerCase() + ' '}alerts found
              </p>
              <p className="mt-1 text-xs leading-5 text-faint">
                Switch lifecycle tabs or adjust source/severity filters to inspect other alerts.
              </p>
            </div>
          }
        />

        {!loading && total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs">
            <div className="flex items-center gap-3 text-faint">
              <span>
                Showing <span className="font-mono text-ink">{startIndex}–{endIndex}</span> of{' '}
                <span className="font-mono text-ink">{total}</span>
              </span>
              <label className="hidden items-center gap-1.5 sm:inline-flex">
                <span>Rows:</span>
                <select
                  aria-label="Alerts per page"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setPage(1)
                  }}
                  className="cursor-pointer rounded border border-line bg-navy-950 px-1.5 py-0.5 font-mono text-xs text-ink focus:border-cyan-400 focus:outline-none"
                >
                  {pageSizeOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <nav aria-label="Security alerts pagination" className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-navy-950 px-2.5 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Prev
              </button>
              <span className="px-2 font-mono text-xs text-muted">
                Page {page} / {Math.max(1, totalPages)}
              </span>
              <button
                type="button"
                disabled={page >= Math.max(1, totalPages)}
                onClick={() => setPage(page + 1)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-navy-950 px-2.5 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </nav>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'acknowledge'
            ? 'Acknowledge security alert?'
            : 'Resolve security alert?'
        }
        description={
          pendingAction?.type === 'acknowledge'
            ? 'Moves this alert from OPEN to ACKNOWLEDGED and appends an audit record.'
            : 'Marks this alert RESOLVED in PostgreSQL and appends an immutable audit record.'
        }
        confirmLabel={
          pendingAction?.type === 'acknowledge' ? 'Acknowledge alert' : 'Resolve alert'
        }
        tone={pendingAction?.type === 'acknowledge' ? 'amber' : 'emerald'}
        details={
          pendingAction
            ? [
                { label: 'Title', value: pendingAction.alert.title },
                { label: 'Source / Severity', value: `${pendingAction.alert.source} · ${pendingAction.alert.severity}` },
                { label: 'Current status', value: pendingAction.alert.status },
              ]
            : []
        }
        showReasonInput
        reasonLabel="Analyst note (optional)"
        reasonPlaceholder="e.g. Verified with user or mitigated via device revocation…"
        busy={actionBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!actionBusy) setPendingAction(null)
        }}
      />
    </div>
  )
}
