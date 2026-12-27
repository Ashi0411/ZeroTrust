import {
  ChevronLeft,
  ChevronRight,
  Code2,
  Lock,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import MonitoringSubNav from '../components/monitoring/MonitoringSubNav'
import DataTable from '../components/ui/DataTable'
import Modal from '../components/ui/Modal'
import Panel from '../components/ui/Panel'
import { ErrorState } from '../components/ui/StateFeedback'
import { formatMonitoringTimestamp } from '../config/monitoringConfig'
import { listAuditLogs } from '../services/securityService'
import { cx } from '../utils/cx'

const pageSizeOptions = [10, 20, 50]

const datePresetOptions = [
  { value: 'all', label: 'All time' },
  { value: '24h', label: 'Last 24h' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
]

function resolveFromDate(preset) {
  if (preset === 'all') return ''
  const now = Date.now()
  if (preset === '24h') return new Date(now - 24 * 3600 * 1000).toISOString()
  if (preset === '7d') return new Date(now - 7 * 24 * 3600 * 1000).toISOString()
  return new Date(now - 30 * 24 * 3600 * 1000).toISOString()
}

function summarizeMetadata(meta) {
  if (!meta || typeof meta !== 'object') return '—'
  const keys = Object.keys(meta)
  if (keys.length === 0) return '—'
  return keys
    .slice(0, 3)
    .map((key) => `${key}: ${typeof meta[key] === 'object' ? JSON.stringify(meta[key]) : String(meta[key])}`)
    .join(' · ')
}

export default function AccessLogsPage() {
  const [logs, setLogs] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [targetTypeFilter, setTargetTypeFilter] = useState('')
  const [datePreset, setDatePreset] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [refreshTick, setRefreshTick] = useState(0)

  const [inspectedLog, setInspectedLog] = useState(null)

  useEffect(() => {
    let active = true
    listAuditLogs({
      search,
      action: actionFilter,
      targetType: targetTypeFilter,
      fromDate: resolveFromDate(datePreset),
      page,
      pageSize,
    })
      .then((data) => {
        if (!active) return
        setLogs(data.items ?? [])
        setTotal(data.total ?? 0)
        setTotalPages(data.total_pages ?? 0)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load immutable audit logs from /api/security/audit-logs.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [search, actionFilter, targetTypeFilter, datePreset, page, pageSize, refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  const hasActiveFilters =
    search.trim() !== '' ||
    actionFilter.trim() !== '' ||
    targetTypeFilter.trim() !== '' ||
    datePreset !== 'all'

  function handleResetFilters() {
    setSearch('')
    setActionFilter('')
    setTargetTypeFilter('')
    setDatePreset('all')
    setPage(1)
  }

  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, total)

  const columns = [
    {
      key: 'created_at',
      label: 'Timestamp (UTC)',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-[11px] text-muted">
          {formatMonitoringTimestamp(row.created_at)}
        </span>
      ),
    },
    {
      key: 'actor',
      label: 'Actor',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-ink">
            {row.actor?.email ?? (row.actor_user_id ? row.actor_user_id.slice(0, 8) : 'System')}
          </p>
          {row.actor?.full_name && (
            <p className="truncate text-[11px] text-faint">{row.actor.full_name}</p>
          )}
        </div>
      ),
    },
    {
      key: 'action',
      label: 'Action',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-xs font-medium text-cyan-300">
          {row.action}
        </span>
      ),
    },
    {
      key: 'resource',
      label: 'Resource / Target',
      render: (row) => (
        <div className="min-w-0">
          <p className="font-mono text-xs text-ink">{row.target_type}</p>
          {row.target_id && (
            <p className="truncate font-mono text-[11px] text-faint">{row.target_id}</p>
          )}
        </div>
      ),
    },
    {
      key: 'ip_address',
      label: 'IP Address',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-xs text-muted">
          {row.ip_address || '—'}
        </span>
      ),
    },
    {
      key: 'metadata',
      label: 'Metadata',
      render: (row) => (
        <div className="flex items-center justify-between gap-2">
          <span
            className="block max-w-xs truncate font-mono text-[11px] text-muted"
            title={JSON.stringify(row.metadata ?? {})}
          >
            {summarizeMetadata(row.metadata)}
          </span>
          <button
            type="button"
            onClick={() => setInspectedLog(row)}
            aria-label={`Inspect metadata for audit entry ${row.id.slice(0, 8)}`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-line bg-navy-950 px-2 py-0.5 font-mono text-[10px] text-muted hover:border-line-strong hover:text-cyan-300"
          >
            <Code2 className="size-3" aria-hidden="true" />
            JSON
          </button>
        </div>
      ),
    },
  ]

  if (loadError && logs.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <MonitoringSubNav />
        <ErrorState
          title="Audit logs unavailable"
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

      {/* Immutability Notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/5 px-4 py-2.5 text-xs text-emerald-200">
        <span className="inline-flex items-center gap-2">
          <Lock className="size-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
          <span>
            <strong>Append-Only Audit Trail (Read-Only)</strong> — Records in{' '}
            <code className="font-mono text-emerald-300">audit_logs</code> cannot be modified or
            deleted through the platform API.
          </span>
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
          GET /api/security/audit-logs
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-navy-900 p-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="relative flex-1 xl:max-w-md">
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
            placeholder="Search action, target type, or target ID…"
            aria-label="Search audit logs"
            className="w-full rounded-lg border border-line bg-navy-950 py-2 pl-9 pr-9 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setPage(1)
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-faint hover:bg-navy-800 hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value)
              setPage(1)
            }}
            placeholder="Filter action (e.g. ALERT_RESOLVED)"
            aria-label="Filter audit logs by action"
            className="rounded-lg border border-line bg-navy-950 px-3 py-1.5 font-mono text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />

          <input
            type="text"
            value={targetTypeFilter}
            onChange={(e) => {
              setTargetTypeFilter(e.target.value)
              setPage(1)
            }}
            placeholder="Target type (e.g. device, alert)"
            aria-label="Filter audit logs by target type"
            className="rounded-lg border border-line bg-navy-950 px-3 py-1.5 font-mono text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />

          <select
            aria-label="Filter audit logs by date range"
            value={datePreset}
            onChange={(e) => {
              setDatePreset(e.target.value)
              setPage(1)
            }}
            className="cursor-pointer rounded-lg border border-line bg-navy-950 px-3 py-1.5 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
          >
            {datePresetOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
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

      <Panel
        padded={false}
        title="Immutable Audit Logs"
        description="Complete chronological log of administrative, device trust, policy, alert, and access-control actions."
      >
        <DataTable
          columns={columns}
          rows={logs}
          minWidthClass="min-w-[1040px]"
          loading={loading}
          skeletonRows={8}
          emptyState={
            <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
                <ScrollText className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-ink">
                {hasActiveFilters ? 'No matching audit records' : 'No audit logs recorded yet'}
              </p>
              <p className="mt-1 text-xs leading-5 text-faint">
                {hasActiveFilters
                  ? 'Clear or broaden your search, action, target type, or date range filters.'
                  : 'Security-relevant actions will be appended automatically in PostgreSQL.'}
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
                  aria-label="Audit logs per page"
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

            <nav aria-label="Audit logs pagination" className="flex items-center gap-1">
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

      {/* Read-Only Metadata Inspector Modal */}
      <Modal
        open={Boolean(inspectedLog)}
        title={inspectedLog ? `Audit Record · ${inspectedLog.action}` : 'Audit Record'}
        description={
          inspectedLog
            ? `${formatMonitoringTimestamp(inspectedLog.created_at)} · Target ${inspectedLog.target_type}${inspectedLog.target_id ? ` (${inspectedLog.target_id})` : ''}`
            : ''
        }
        onClose={() => setInspectedLog(null)}
        footer={
          <button
            type="button"
            onClick={() => setInspectedLog(null)}
            className="cursor-pointer rounded-lg border border-line bg-navy-900 px-3.5 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink"
          >
            Close
          </button>
        }
      >
        {inspectedLog && (
          <div className="space-y-3">
            <dl className="divide-y divide-line/70 rounded-lg border border-line bg-navy-950/60 px-3.5 text-xs">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-faint">Audit UUID</dt>
                <dd className="font-mono text-[11px] text-ink">{inspectedLog.id}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-faint">Actor</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {inspectedLog.actor?.email ?? inspectedLog.actor_user_id ?? 'System'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-faint">IP Address</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {inspectedLog.ip_address || '—'}
                </dd>
              </div>
            </dl>
            <div>
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-faint">
                Immutable Metadata Payload (JSON)
              </p>
              <pre className="app-scroll max-h-64 overflow-auto rounded-lg border border-line bg-navy-950 p-3 font-mono text-[11px] leading-5 text-cyan-200">
                {JSON.stringify(inspectedLog.metadata ?? {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
