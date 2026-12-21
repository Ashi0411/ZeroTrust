import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Eye,
  Radar,
  RotateCcw,
} from 'lucide-react'
import { cx } from '../../utils/cx'
import AnomalyScoreBar from '../ui/AnomalyScoreBar'
import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

const pageSizeOptions = [8, 12, 20]

function ActionIconButton({ label, onClick, disabled, tone = 'default', children }) {
  const tones = {
    default: 'text-muted hover:bg-navy-800 hover:text-ink',
    amber: 'text-muted hover:bg-amber-400/15 hover:text-amber-300',
    violet: 'text-muted hover:bg-violet-400/15 hover:text-violet-300',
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
  sortBy,
  sortDirection,
  onSortColumn,
  loading,
  selectedAnomalyId,
  hasActiveFilters,
  onResetFilters,
  onViewDetails,
  onInvestigate,
  onReview,
  onResolve,
}) {
  const startIndex = totalFiltered === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, totalFiltered)

  const columns = [
    {
      key: 'id',
      label: 'Anomaly ID',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-xs font-medium text-ink">{row.id}</span>
      ),
    },
    {
      key: 'user',
      label: 'User',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-ink">{row.user.username}</p>
          <p className="truncate text-[11px] text-faint">{row.user.department}</p>
        </div>
      ),
    },
    {
      key: 'activityType',
      label: 'Activity Type',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-ink">{row.activityType}</p>
          <p className="font-mono text-[11px] text-faint">Deviation {row.deviation}</p>
        </div>
      ),
    },
    {
      key: 'device',
      label: 'Device',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-ink">{row.device.name}</p>
          <p className="truncate text-[11px] text-faint">{row.device.os}</p>
        </div>
      ),
    },
    {
      key: 'ipAddress',
      label: 'IP Address',
      render: (row) => <span className="whitespace-nowrap font-mono text-xs text-ink">{row.ipAddress}</span>,
    },
    {
      key: 'location',
      label: 'Location',
      render: (row) => <span className="text-xs text-muted">{row.location}</span>,
    },
    {
      key: 'detectedAt',
      label: 'Detected',
      sortable: true,
      sortKey: 'detectedAt',
      render: (row) => (
        <div className="whitespace-nowrap">
          <p className="text-xs text-ink">{row.detectedRelative}</p>
          <p className="font-mono text-[10px] text-faint">{row.detectedDisplay}</p>
        </div>
      ),
    },
    {
      key: 'anomalyScore',
      label: 'Anomaly Score',
      sortable: true,
      sortKey: 'anomalyScore',
      render: (row) => <AnomalyScoreBar score={row.anomalyScore} className="w-24" />,
    },
    {
      key: 'severity',
      label: 'Severity',
      render: (row) => <StatusBadge value={row.severity} dot />,
    },
    {
      key: 'investigationStatus',
      label: 'Status',
      render: (row) => <StatusBadge value={row.investigationStatus} dot />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-0.5" data-no-row-click>
          <ActionIconButton
            label={`View behaviour details for ${row.id}`}
            onClick={() => onViewDetails(row)}
          >
            <Eye className="size-4" aria-hidden="true" />
          </ActionIconButton>
          <ActionIconButton
            label={
              row.investigationStatus === 'Investigating'
                ? `${row.id} is already under investigation`
                : `Mark ${row.id} as investigating`
            }
            disabled={
              row.investigationStatus === 'Investigating' ||
              row.investigationStatus === 'Resolved'
            }
            tone="amber"
            onClick={() => onInvestigate(row)}
          >
            <Radar className="size-4" aria-hidden="true" />
          </ActionIconButton>
          <ActionIconButton
            label={
              row.investigationStatus === 'Reviewed'
                ? `${row.id} is already reviewed`
                : `Mark ${row.id} as reviewed`
            }
            disabled={
              row.investigationStatus === 'Reviewed' ||
              row.investigationStatus === 'Resolved'
            }
            tone="violet"
            onClick={() => onReview(row)}
          >
            <ClipboardCheck className="size-4" aria-hidden="true" />
          </ActionIconButton>
          <ActionIconButton
            label={
              row.investigationStatus === 'Resolved'
                ? `${row.id} is already resolved`
                : `Resolve anomaly ${row.id}`
            }
            disabled={row.investigationStatus === 'Resolved'}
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
          ? 'No UEBA records match your current search, severity, scenario, or status filters.'
          : 'All monitored principals are operating within simulated normal baselines.'}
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
      description="Click any anomaly row or View Details to inspect user baselines, login history, device history, and linked risk context."
      action={
        <span className="rounded border border-line bg-navy-950 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-faint">
          Simulated UEBA · Mock State
        </span>
      }
    >
      <DataTable
        columns={columns}
        rows={anomalies}
        minWidthClass="min-w-[1280px]"
        loading={loading}
        skeletonRows={pageSize > 8 ? 8 : pageSize}
        selectedRowId={selectedAnomalyId}
        onRowClick={onViewDetails}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSort={onSortColumn}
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
                aria-label="Rows per page"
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

          <nav aria-label="Anomaly table pagination" className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-navy-950 px-2.5 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Prev
            </button>

            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => {
              const current = pageNumber === page
              return (
                <button
                  key={pageNumber}
                  type="button"
                  aria-current={current ? 'page' : undefined}
                  onClick={() => onPageChange(pageNumber)}
                  className={cx(
                    'flex size-8 cursor-pointer items-center justify-center rounded-lg border font-mono text-xs font-medium transition-colors',
                    current
                      ? 'border-cyan-400/50 bg-navy-700 text-ink'
                      : 'border-line bg-navy-950 text-muted hover:border-line-strong hover:text-ink',
                  )}
                >
                  {pageNumber}
                </button>
              )
            })}

            <button
              type="button"
              disabled={page >= totalPages}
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
