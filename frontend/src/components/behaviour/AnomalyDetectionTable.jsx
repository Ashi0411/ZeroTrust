import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  UserRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  formatAnomalyType,
  formatUtcTimestamp,
} from '../../config/analyticsConfig'
import { cx } from '../../utils/cx'
import AnomalyScoreBar from '../ui/AnomalyScoreBar'
import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

const pageSizeOptions = [10, 20, 50]

function ActionIconButton({ label, onClick, disabled, tone = 'default', children }) {
  const tones = {
    default: 'text-muted hover:bg-navy-800 hover:text-ink',
    emerald: 'text-muted hover:bg-emerald-400/15 hover:text-emerald-300',
  }

  return (
    <button
      type="button"
      data-no-row-click
      disabled={disabled}
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
      className={cx(
        'flex size-8 cursor-pointer items-center justify-center rounded-lg border border-transparent transition-colors',
        tones[tone],
        'disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted',
      )}
    >
      {children}
    </button>
  )
}

export default function AnomalyDetectionTable({
  anomalies,
  totalFiltered,
  page,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  loading,
  selectedAnomalyId,
  hasActiveFilters,
  onResetFilters,
  onViewDetails,
  onResolve,
}) {
  const startIndex = totalFiltered === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, totalFiltered)

  const columns = [
    {
      key: 'id',
      label: 'Anomaly ID',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-xs font-medium text-ink">
          {row.id.slice(0, 8)}
        </span>
      ),
    },
    {
      key: 'user',
      label: 'User',
      render: (row) => (
        <div className="min-w-0">
          <Link
            to={`/behaviour/users/${row.user_id}`}
            data-no-row-click
            onClick={(event) => event.stopPropagation()}
            className="block truncate font-mono text-xs text-cyan-300 hover:text-cyan-200 hover:underline"
          >
            {row.user?.email ?? row.user_id}
          </Link>
          <p className="truncate text-[11px] text-faint">
            {row.user?.full_name ?? 'User'}
            {row.user?.department ? ` · ${row.user.department}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'anomaly_type',
      label: 'Detection Rule',
      render: (row) => (
        <div className="min-w-0 max-w-xs">
          <p className="truncate text-xs font-medium text-ink">
            {formatAnomalyType(row.anomaly_type)}
          </p>
          <p className="truncate text-[11px] text-faint" title={row.description}>
            {row.description}
          </p>
        </div>
      ),
    },
    {
      key: 'detected_at',
      label: 'Detected (UTC)',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-[11px] text-muted">
          {formatUtcTimestamp(row.detected_at)}
        </span>
      ),
    },
    {
      key: 'score',
      label: 'Score',
      render: (row) => <AnomalyScoreBar score={row.score} className="w-24" />,
    },
    {
      key: 'severity',
      label: 'Severity',
      render: (row) => <StatusBadge value={row.severity} dot />,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge value={row.resolved_at ? 'RESOLVED' : 'OPEN'} dot />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-0.5" data-no-row-click>
          <ActionIconButton
            label={`Inspect anomaly ${row.id.slice(0, 8)}`}
            onClick={() => onViewDetails(row)}
          >
            <Eye className="size-4" aria-hidden="true" />
          </ActionIconButton>
          <Link
            to={`/behaviour/users/${row.user_id}`}
            title="Open full user behaviour profile"
            aria-label={`Open behaviour profile for ${row.user?.email ?? row.user_id}`}
            onClick={(event) => event.stopPropagation()}
            className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-navy-800 hover:text-cyan-300"
          >
            <UserRound className="size-4" aria-hidden="true" />
          </Link>
          <ActionIconButton
            label={
              row.resolved_at
                ? `Anomaly ${row.id.slice(0, 8)} is already resolved`
                : `Resolve anomaly ${row.id.slice(0, 8)}`
            }
            disabled={Boolean(row.resolved_at)}
            tone="emerald"
            onClick={() => onResolve(row)}
          >
            <CheckCircle2 className="size-4" aria-hidden="true" />
          </ActionIconButton>
        </div>
      ),
    },
  ]

  const emptyState = (
    <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
        <Activity className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-ink">
        {hasActiveFilters ? 'No matching anomalies found' : 'No behaviour anomalies detected'}
      </p>
      <p className="mt-1 text-xs leading-5 text-faint">
        {hasActiveFilters
          ? 'No backend anomaly records match your current search, severity, rule, or status filters.'
          : 'No rule-based behavioural anomalies are currently recorded in PostgreSQL.'}
      </p>
      {hasActiveFilters && (
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-850 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:border-line-strong hover:text-cyan-200"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reset all filters
        </button>
      )}
    </div>
  )

  return (
    <Panel
      padded={false}
      title="Anomaly Detection Queue"
      description="Click any row to inspect rule-based evidence and user baseline context, or resolve verified anomalies."
      action={
        <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
          GET /api/analytics/anomalies
        </span>
      }
    >
      <DataTable
        columns={columns}
        rows={anomalies}
        minWidthClass="min-w-[1040px]"
        loading={loading}
        skeletonRows={6}
        selectedRowId={selectedAnomalyId}
        onRowClick={onViewDetails}
        emptyState={emptyState}
      />

      {!loading && totalFiltered > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs">
          <div className="flex items-center gap-3 text-faint">
            <span>
              Showing <span className="font-mono text-ink">{startIndex}–{endIndex}</span> of{' '}
              <span className="font-mono text-ink">{totalFiltered}</span>
            </span>
            <label className="hidden items-center gap-1.5 sm:inline-flex">
              <span>Rows:</span>
              <select
                aria-label="Anomalies per page"
                value={pageSize}
                onChange={(event) => onPageSizeChange(Number(event.target.value))}
                className="cursor-pointer rounded border border-line bg-navy-950 px-1.5 py-0.5 font-mono text-xs text-ink focus:border-cyan-400 focus:outline-none"
              >
                {pageSizeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <nav aria-label="Anomaly pagination" className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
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
              onClick={() => onPageChange(page + 1)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-navy-950 px-2.5 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </button>
          </nav>
        </div>
      )}
    </Panel>
  )
}
