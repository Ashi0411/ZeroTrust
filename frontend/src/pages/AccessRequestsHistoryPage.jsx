import {
  ChevronLeft,
  ChevronRight,
  Filter,
  History,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import AccessSubNav from '../components/policies/AccessSubNav'
import DataTable from '../components/ui/DataTable'
import Panel from '../components/ui/Panel'
import RiskScoreBar from '../components/ui/RiskScoreBar'
import SegmentedControl from '../components/ui/SegmentedControl'
import { ErrorState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import { env } from '../config/env'
import {
  ACCESS_DECISIONS,
  formatAccessTimestamp,
} from '../config/policyConfig'
import {
  listAccessRequests,
  listResources,
} from '../services/policyAccessService'
import { cx } from '../utils/cx'

const pageSizeOptions = [10, 20, 50]

const decisionOptions = [
  { id: 'all', label: 'All' },
  ...ACCESS_DECISIONS.map((dec) => ({
    id: dec,
    label: dec === 'STEP_UP_MFA' ? 'Step-Up MFA' : dec,
  })),
]

export default function AccessRequestsHistoryPage() {
  const [requests, setRequests] = useState([])
  const [resources, setResources] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [search, setSearch] = useState('')
  const [decisionFilter, setDecisionFilter] = useState('all')
  const [resourceFilter, setResourceFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      listAccessRequests({
        search,
        decision: decisionFilter,
        resourceId: resourceFilter,
        page,
        pageSize,
      }),
      listResources().catch(() => []),
    ])
      .then(([reqData, resList]) => {
        if (!active) return
        setRequests(reqData.items ?? [])
        setTotal(reqData.total ?? 0)
        setTotalPages(reqData.total_pages ?? 0)
        setResources(resList)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load access request history from /api/access/requests.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [search, decisionFilter, resourceFilter, page, pageSize, refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  const hasActiveFilters =
    search.trim() !== '' || decisionFilter !== 'all' || resourceFilter !== 'all'

  function handleResetFilters() {
    setSearch('')
    setDecisionFilter('all')
    setResourceFilter('all')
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
          {formatAccessTimestamp(row.created_at)}
        </span>
      ),
    },
    {
      key: 'user',
      label: 'User',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-ink">
            {row.user_email ?? row.user?.email ?? row.user_id}
          </p>
          {(row.user_name ?? row.user?.full_name) && (
            <p className="truncate text-[11px] text-faint">
              {row.user_name ?? row.user?.full_name}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'device',
      label: 'Device',
      render: (row) => (
        <span className="font-mono text-xs text-muted">
          {row.device_name ?? row.device?.name ?? (row.device_id ? row.device_id.slice(0, 8) : 'Unknown')}
        </span>
      ),
    },
    {
      key: 'resource',
      label: 'Resource',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-ink">
            {row.resource_name ?? row.resource?.name ?? row.resource_id}
          </p>
          {(row.resource_code ?? row.resource?.code) && (
            <p className="font-mono text-[10px] text-faint">
              {row.resource_code ?? row.resource?.code}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'risk_score',
      label: 'Risk Score',
      render: (row) =>
        row.risk_score !== null && row.risk_score !== undefined ? (
          <RiskScoreBar score={row.risk_score} className="w-24" />
        ) : (
          <span className="font-mono text-xs text-faint">—</span>
        ),
    },
    {
      key: 'decision',
      label: 'Decision',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge value={row.decision} dot />
          {row.step_up_verified && (
            <span
              title="Verified with Step-Up MFA"
              className="inline-flex items-center gap-0.5 rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300"
            >
              <KeyRound className="size-2.5" aria-hidden="true" />
              MFA
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'reasons',
      label: 'PDP Reasons',
      render: (row) => (
        <ul className="max-w-sm space-y-0.5 text-[11px] text-muted">
          {(row.reasons ?? []).slice(0, 2).map((reason, idx) => (
            <li key={`${reason}-${idx}`} className="truncate" title={reason}>
              • {reason}
            </li>
          ))}
        </ul>
      ),
    },
  ]

  if (loadError && requests.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <AccessSubNav />
        <ErrorState
          title="Access request history unavailable"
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
            placeholder="Search user, device, resource, or PDP reason…"
            aria-label="Search access requests"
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
              className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-faint hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            label="Filter by PDP decision"
            value={decisionFilter}
            options={decisionOptions}
            onChange={(val) => {
              setDecisionFilter(val)
              setPage(1)
            }}
          />

          <div className="relative flex items-center">
            <Filter
              className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
              aria-hidden="true"
            />
            <select
              aria-label="Filter by resource"
              value={resourceFilter}
              onChange={(e) => {
                setResourceFilter(e.target.value)
                setPage(1)
              }}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All resources</option>
              {resources.map((res) => (
                <option key={res.id} value={res.id}>
                  {res.name}
                </option>
              ))}
            </select>
          </div>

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
        title="PDP Access Request History"
        description="Chronological record of Zero Trust access decisions across ABC Technologies protected resources."
        action={
          <span
            className={cx(
              'rounded border px-2 py-1 font-mono text-[10px] uppercase tracking-wider',
              env.useApi
                ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300'
                : 'border-amber-400/30 bg-amber-400/10 text-amber-300',
            )}
          >
            {env.useApi ? 'GET /api/access/requests' : 'Preview Fallback'}
          </span>
        }
      >
        <DataTable
          columns={columns}
          rows={requests}
          minWidthClass="min-w-[1100px]"
          loading={loading}
          skeletonRows={6}
          emptyState={
            <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
                <History className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-ink">
                {hasActiveFilters ? 'No matching access requests' : 'No access requests recorded yet'}
              </p>
              <p className="mt-1 text-xs text-faint">
                Request access to a protected resource to see live ALLOW, STEP_UP_MFA, and DENY
                decisions logged here.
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
                  aria-label="Access requests per page"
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

            <nav aria-label="Access request history pagination" className="flex items-center gap-1">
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
    </div>
  )
}
