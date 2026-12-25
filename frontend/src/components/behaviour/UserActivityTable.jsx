import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Filter,
  RotateCcw,
  Search,
  UserRound,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  ACTIVITY_OUTCOMES,
  formatUtcTimestamp,
} from '../../config/analyticsConfig'
import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

const pageSizeOptions = [10, 20, 50]

export default function UserActivityTable({
  activities,
  total,
  page,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  search,
  onSearchChange,
  outcomeFilter,
  onOutcomeChange,
  actionFilter,
  onActionFilterChange,
  hasActiveFilters,
  onResetFilters,
  loading,
}) {
  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, total)

  const columns = [
    {
      key: 'created_at',
      label: 'Timestamp (UTC)',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-[11px] text-muted">
          {formatUtcTimestamp(row.created_at)}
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
      key: 'action',
      label: 'Action',
      render: (row) => (
        <span className="font-mono text-xs font-medium text-ink">{row.action}</span>
      ),
    },
    {
      key: 'resource_code',
      label: 'Resource',
      render: (row) => (
        <span className="font-mono text-xs text-muted">{row.resource_code || '—'}</span>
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
      key: 'outcome',
      label: 'Outcome',
      render: (row) => <StatusBadge value={row.outcome} dot />,
    },
    {
      key: 'profile',
      label: 'Profile',
      align: 'right',
      render: (row) => (
        <Link
          to={`/behaviour/users/${row.user_id}`}
          title="View user behaviour baseline"
          aria-label={`View behaviour profile for ${row.user?.email ?? row.user_id}`}
          className="inline-flex items-center gap-1 rounded-lg border border-line bg-navy-950 px-2.5 py-1 text-[11px] font-medium text-muted hover:border-line-strong hover:text-cyan-300"
        >
          <UserRound className="size-3.5" aria-hidden="true" />
          Profile
        </Link>
      ),
    },
  ]

  const emptyState = (
    <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
        <Activity className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-ink">
        {hasActiveFilters ? 'No matching user activities' : 'No user activities recorded yet'}
      </p>
      <p className="mt-1 text-xs leading-5 text-faint">
        {hasActiveFilters
          ? 'Adjust your search, action, or outcome filters to view matching records.'
          : 'Resource access activities will appear here once ingested via /api/analytics/activities.'}
      </p>
      {hasActiveFilters && (
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-850 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:border-line-strong hover:text-cyan-200"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reset filters
        </button>
      )}
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-navy-900 p-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="relative flex-1 xl:max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search by email, resource code, or IP…"
            aria-label="Search user activities"
            className="w-full rounded-lg border border-line bg-navy-950 py-2 pl-9 pr-9 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear activity search"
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
            onChange={(event) => onActionFilterChange(event.target.value)}
            placeholder="Filter action (e.g. READ, EXPORT)"
            aria-label="Filter by action"
            className="rounded-lg border border-line bg-navy-950 px-3 py-1.5 text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />

          <div className="relative flex items-center">
            <Filter
              className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
              aria-hidden="true"
            />
            <select
              aria-label="Filter by outcome"
              value={outcomeFilter}
              onChange={(event) => onOutcomeChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All outcomes</option>
              {ACTIVITY_OUTCOMES.map((outcome) => (
                <option key={outcome} value={outcome}>
                  {outcome}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-cyan-300 hover:bg-navy-800 hover:text-cyan-200"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>

      <Panel
        padded={false}
        title="User Activity Monitoring"
        description="Audited user resource actions recorded in user_activities."
        action={
          <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            GET /api/analytics/activities
          </span>
        }
      >
        <DataTable
          columns={columns}
          rows={activities}
          minWidthClass="min-w-[920px]"
          loading={loading}
          skeletonRows={6}
          emptyState={emptyState}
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
                  aria-label="Activities per page"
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

            <nav aria-label="User activity pagination" className="flex items-center gap-1">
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
    </div>
  )
}
