import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react'
import { cx } from '../../utils/cx'
import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'
import RiskScoreBar from '../ui/RiskScoreBar'
import StatusBadge from '../ui/StatusBadge'

const pageSizeOptions = [8, 12, 20]

export default function RiskAssessmentTable({
  assessments,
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
  selectedAssessmentId,
  hasActiveFilters,
  onResetFilters,
  onViewDetails,
}) {
  const startIndex = totalFiltered === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, totalFiltered)

  const columns = [
    {
      key: 'id',
      label: 'Assessment ID',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-xs font-medium text-ink">{row.id}</span>
      ),
    },
    {
      key: 'user',
      label: 'User',
      render: (row) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-xs text-ink">{row.user.username}</span>
            {row.user.accountStatus === 'Revoked' && <StatusBadge value="Revoked" />}
          </div>
          <p className="truncate text-[11px] text-faint">{row.user.department}</p>
        </div>
      ),
    },
    {
      key: 'device',
      label: 'Device',
      render: (row) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-xs text-ink">{row.device.name}</span>
            {row.device.trustStatus !== 'Trusted' && (
              <StatusBadge value={row.device.trustStatus} />
            )}
          </div>
          <p className="truncate text-[11px] text-faint">{row.device.os}</p>
        </div>
      ),
    },
    {
      key: 'resource',
      label: 'Requested Resource',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-ink">{row.resource.name}</p>
          <p className="mt-0.5 text-[11px] text-faint">
            <span className="font-mono text-muted">{row.resource.action}</span> ·{' '}
            {row.resource.sensitivity}
          </p>
        </div>
      ),
    },
    {
      key: 'riskScore',
      label: 'Risk Score',
      sortable: true,
      sortKey: 'riskScore',
      render: (row) => <RiskScoreBar score={row.riskScore} className="w-28" />,
    },
    {
      key: 'riskLevel',
      label: 'Risk Level',
      render: (row) => <StatusBadge value={row.riskLevel} dot />,
    },
    {
      key: 'decision',
      label: 'Access Decision',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge value={row.decision} dot />
          {row.policyOverride && (
            <span
              title={row.overrideReason ?? 'Mandatory policy override'}
              className="rounded border border-violet-400/35 bg-violet-400/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-violet-300"
            >
              OVERRIDE
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'timestamp',
      label: 'Timestamp',
      sortable: true,
      sortKey: 'timestamp',
      render: (row) => (
        <div className="whitespace-nowrap">
          <p className="text-xs text-ink">{row.timestampRelative}</p>
          <p className="font-mono text-[10px] text-faint">{row.timestampDisplay}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Details',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          data-no-row-click
          onClick={(event) => {
            event.stopPropagation()
            onViewDetails(row)
          }}
          aria-label={`View details for assessment ${row.id}`}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-950 px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-line-strong hover:bg-navy-800 hover:text-ink"
        >
          <Eye className="size-3.5" aria-hidden="true" />
          <span>View</span>
        </button>
      ),
    },
  ]

  const emptyState = (
    <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
        <ShieldAlert className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-ink">
        {hasActiveFilters ? 'No matching risk assessments' : 'No risk assessments available'}
      </p>
      <p className="mt-1 text-xs leading-5 text-faint">
        {hasActiveFilters
          ? 'No assessments match the active search query, risk level, decision, or date window.'
          : 'No contextual risk evaluations are present in this snapshot.'}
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
      title="Risk Assessments"
      description="Select any assessment row or click View to inspect factor contributions, policy overrides, and MFA re-evaluation."
      action={
        <span className="rounded border border-line bg-navy-950 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-faint">
          Mock Assessments · Prototype Scoring
        </span>
      }
    >
      <DataTable
        columns={columns}
        rows={assessments}
        minWidthClass="min-w-[1140px]"
        loading={loading}
        skeletonRows={pageSize > 8 ? 8 : pageSize}
        selectedRowId={selectedAssessmentId}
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

          <nav aria-label="Risk assessments pagination" className="flex items-center gap-1">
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
