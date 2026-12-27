import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  RotateCcw,
  Search,
  UserRound,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatUtcTimestamp } from '../../config/analyticsConfig'
import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'
import SegmentedControl from '../ui/SegmentedControl'
import StatusBadge from '../ui/StatusBadge'

const pageSizeOptions = [10, 20, 50]

const loginResultOptions = [
  { id: 'all', label: 'All' },
  { id: 'success', label: 'Success' },
  { id: 'failed', label: 'Failed' },
]

export default function LoginHistoryTable({
  logins,
  total,
  page,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  emailSearch,
  onEmailSearchChange,
  resultFilter,
  onResultFilterChange,
  ipFilter,
  onIpFilterChange,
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
      key: 'email_attempted',
      label: 'Account Attempted',
      render: (row) =>
        row.user_id ? (
          <Link
            to={`/behaviour/users/${row.user_id}`}
            className="font-mono text-xs text-cyan-300 hover:text-cyan-200 hover:underline"
          >
            {row.email_attempted}
          </Link>
        ) : (
          <span className="font-mono text-xs text-ink">{row.email_attempted}</span>
        ),
    },
    {
      key: 'success',
      label: 'Result',
      render: (row) => <StatusBadge value={row.success ? 'Success' : 'Failed'} dot />,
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
      key: 'failure_reason',
      label: 'Failure Reason / Details',
      render: (row) => (
        <span className="text-xs text-muted">
          {row.success ? 'Authenticated' : row.failure_reason || 'Authentication failed'}
        </span>
      ),
    },
    {
      key: 'user_agent',
      label: 'User Agent',
      render: (row) => (
        <span
          className="block max-w-[220px] truncate font-mono text-[11px] text-faint"
          title={row.user_agent || ''}
        >
          {row.user_agent || '—'}
        </span>
      ),
    },
    {
      key: 'profile',
      label: 'Profile',
      align: 'right',
      render: (row) =>
        row.user_id ? (
          <Link
            to={`/behaviour/users/${row.user_id}`}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-navy-950 px-2.5 py-1 text-[11px] font-medium text-muted hover:border-line-strong hover:text-cyan-300"
          >
            <UserRound className="size-3.5" aria-hidden="true" />
            Profile
          </Link>
        ) : (
          <span className="font-mono text-[11px] text-faint">Unmapped</span>
        ),
    },
  ]

  const emptyState = (
    <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
        <KeyRound className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-ink">
        {hasActiveFilters ? 'No matching login records' : 'No login attempts recorded yet'}
      </p>
      <p className="mt-1 text-xs leading-5 text-faint">
        {hasActiveFilters
          ? 'Adjust your email, success/failure, or IP filter to find matching login attempts.'
          : 'Authentication attempts appear here automatically from login_history.'}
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
            value={emailSearch}
            onChange={(event) => onEmailSearchChange(event.target.value)}
            placeholder="Filter by account email…"
            aria-label="Filter login history by email"
            className="w-full rounded-lg border border-line bg-navy-950 py-2 pl-9 pr-9 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
          {emailSearch && (
            <button
              type="button"
              onClick={() => onEmailSearchChange('')}
              aria-label="Clear email filter"
              className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-faint hover:bg-navy-800 hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            label="Filter login outcome"
            value={resultFilter}
            options={loginResultOptions}
            onChange={onResultFilterChange}
          />

          <input
            type="text"
            value={ipFilter}
            onChange={(event) => onIpFilterChange(event.target.value)}
            placeholder="Filter IP address…"
            aria-label="Filter login history by IP address"
            className="rounded-lg border border-line bg-navy-950 px-3 py-1.5 font-mono text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />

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
        title="Login History"
        description="Successful and failed authentication attempts recorded in login_history."
        action={
          <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            GET /api/analytics/login-history
          </span>
        }
      >
        <DataTable
          columns={columns}
          rows={logins}
          minWidthClass="min-w-[960px]"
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
                  aria-label="Login records per page"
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

            <nav aria-label="Login history pagination" className="flex items-center gap-1">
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
