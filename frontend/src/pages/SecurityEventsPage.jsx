import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import MonitoringSubNav from '../components/monitoring/MonitoringSubNav'
import SecurityEventDetailsDrawer from '../components/monitoring/SecurityEventDetailsDrawer'
import DataTable from '../components/ui/DataTable'
import Panel from '../components/ui/Panel'
import SegmentedControl from '../components/ui/SegmentedControl'
import { ErrorState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import {
  ACCESS_DECISIONS,
  SEVERITY_LEVELS,
  SEVERITY_RANK,
  formatEventTypeLabel,
  formatMonitoringTimestamp,
} from '../config/monitoringConfig'
import {
  getSecurityEventById,
  listSecurityEvents,
} from '../services/securityService'
import { cx } from '../utils/cx'

const pageSizeOptions = [10, 20, 50]

const severityOptions = [
  { id: 'all', label: 'All' },
  ...SEVERITY_LEVELS.map((sev) => ({
    id: sev,
    label: sev.charAt(0) + sev.slice(1).toLowerCase(),
  })),
]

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

export default function SecurityEventsPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const [events, setEvents] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState(() => searchParams.get('severity') || 'all')
  const [decisionFilter, setDecisionFilter] = useState('all')
  const [eventTypeFilter, setEventTypeFilter] = useState('')
  const [datePreset, setDatePreset] = useState('all')
  const [sortBy, setSortBy] = useState('created_at')
  const [sortDirection, setSortDirection] = useState('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [refreshTick, setRefreshTick] = useState(0)

  const [selectedEvent, setSelectedEvent] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // Optional deep link: /monitoring/events?id=<event_uuid>
  const deepLinkId = searchParams.get('id')
  useEffect(() => {
    if (!deepLinkId) return undefined
    let active = true
    getSecurityEventById(deepLinkId)
      .then((detail) => {
        if (active) setSelectedEvent(detail)
      })
      .catch(() => {
        // Ignore invalid deep links gracefully.
      })
    return () => {
      active = false
    }
  }, [deepLinkId])

  useEffect(() => {
    let active = true
    listSecurityEvents({
      search,
      severity: severityFilter,
      decision: decisionFilter,
      eventType: eventTypeFilter,
      fromDate: resolveFromDate(datePreset),
      page,
      pageSize,
    })
      .then((data) => {
        if (!active) return
        setEvents(data.items ?? [])
        setTotal(data.total ?? 0)
        setTotalPages(data.total_pages ?? 0)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load security events from /api/security/events.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [search, severityFilter, decisionFilter, eventTypeFilter, datePreset, page, pageSize, refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  const sortedEvents = useMemo(() => {
    const items = [...events]
    items.sort((a, b) => {
      let cmp = 0
      if (sortBy === 'severity') {
        cmp = (SEVERITY_RANK[a.severity] ?? 0) - (SEVERITY_RANK[b.severity] ?? 0)
      } else {
        cmp = Date.parse(a.created_at) - Date.parse(b.created_at)
      }
      return sortDirection === 'asc' ? cmp : -cmp
    })
    return items
  }, [events, sortBy, sortDirection])

  async function handleInspectEvent(row) {
    setSelectedEvent(row)
    setLoadingDetail(true)
    try {
      const fresh = await getSecurityEventById(row.id)
      setSelectedEvent(fresh)
    } catch {
      // Keep list payload if refetch fails.
    } finally {
      setLoadingDetail(false)
    }
  }

  function handleSortColumn(field) {
    if (sortBy === field) {
      setSortDirection((cur) => (cur === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortBy(field)
      setSortDirection('desc')
    }
  }

  const hasActiveFilters =
    search.trim() !== '' ||
    severityFilter !== 'all' ||
    decisionFilter !== 'all' ||
    eventTypeFilter.trim() !== '' ||
    datePreset !== 'all'

  function handleResetFilters() {
    setSearch('')
    setSeverityFilter('all')
    setDecisionFilter('all')
    setEventTypeFilter('')
    setDatePreset('all')
    setPage(1)
  }

  const startIndex = total === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, total)

  const columns = [
    {
      key: 'created_at',
      label: 'Timestamp (UTC)',
      sortable: true,
      sortKey: 'created_at',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-[11px] text-muted">
          {formatMonitoringTimestamp(row.created_at)}
        </span>
      ),
    },
    {
      key: 'event_type',
      label: 'Event Type',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-xs font-medium text-ink">
          {formatEventTypeLabel(row.event_type)}
        </span>
      ),
    },
    {
      key: 'severity',
      label: 'Severity',
      sortable: true,
      sortKey: 'severity',
      render: (row) => <StatusBadge value={row.severity} dot />,
    },
    {
      key: 'decision',
      label: 'PDP Decision',
      render: (row) =>
        row.decision ? (
          <StatusBadge value={row.decision} dot />
        ) : (
          <span className="font-mono text-[11px] text-faint">—</span>
        ),
    },
    {
      key: 'user',
      label: 'Subject',
      render: (row) => (
        <span className="font-mono text-xs text-muted">
          {row.user?.email ?? (row.user_id ? row.user_id.slice(0, 8) : 'System')}
        </span>
      ),
    },
    {
      key: 'summary',
      label: 'Summary',
      render: (row) => (
        <p className="max-w-sm truncate text-xs text-ink" title={row.summary}>
          {row.summary}
        </p>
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
          onClick={(e) => {
            e.stopPropagation()
            handleInspectEvent(row)
          }}
          aria-label={`Inspect security event ${row.id.slice(0, 8)}`}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-navy-950 px-2.5 py-1 text-[11px] font-medium text-muted hover:border-line-strong hover:text-cyan-300"
        >
          <Eye className="size-3.5" aria-hidden="true" />
          Inspect
        </button>
      ),
    },
  ]

  if (loadError && events.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <MonitoringSubNav />
        <ErrorState
          title="Security events unavailable"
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

      {/* Filters bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-navy-900 p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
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
              placeholder="Search event summary or event type…"
              aria-label="Search security events"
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
            <SegmentedControl
              label="Filter by severity"
              value={severityFilter}
              options={severityOptions}
              onChange={(val) => {
                setSeverityFilter(val)
                setPage(1)
              }}
            />

            <div className="relative flex items-center">
              <Filter
                className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
                aria-hidden="true"
              />
              <select
                aria-label="Filter by PDP decision"
                value={decisionFilter}
                onChange={(e) => {
                  setDecisionFilter(e.target.value)
                  setPage(1)
                }}
                className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
              >
                <option value="all">All PDP decisions</option>
                {ACCESS_DECISIONS.map((dec) => (
                  <option key={dec} value={dec}>
                    {dec}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={eventTypeFilter}
              onChange={(e) => {
                setEventTypeFilter(e.target.value)
                setPage(1)
              }}
              placeholder="Event type (e.g. PDP_DECISION)"
              aria-label="Filter by exact event type"
              className="rounded-lg border border-line bg-navy-950 px-3 py-1.5 font-mono text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />

            <select
              aria-label="Filter by date range"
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
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-xs">
          <p className="text-faint">
            Showing <span className="font-mono text-ink">{total}</span> matching security events
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-cyan-300 hover:bg-navy-800 hover:text-cyan-200"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset filters
            </button>
          )}
        </div>
      </div>

      <Panel
        padded={false}
        title="Security Events Stream"
        description="Includes PDP access decisions (ALLOW, STEP_UP_MFA, DENY), policy changes, and UBA/Risk detections."
        action={
          <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            GET /api/security/events
          </span>
        }
      >
        <DataTable
          columns={columns}
          rows={sortedEvents}
          minWidthClass="min-w-[980px]"
          loading={loading}
          skeletonRows={6}
          selectedRowId={selectedEvent?.id ?? null}
          onRowClick={handleInspectEvent}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onSort={handleSortColumn}
          emptyState={
            <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
                <Activity className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-ink">
                {hasActiveFilters ? 'No matching security events' : 'No security events recorded'}
              </p>
              <p className="mt-1 text-xs leading-5 text-faint">
                {hasActiveFilters
                  ? 'Try clearing or broadening your severity, decision, or date filters.'
                  : 'Security events and PDP access decisions will appear here once ingested.'}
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
                  aria-label="Events per page"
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

            <nav aria-label="Security events pagination" className="flex items-center gap-1">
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

      <SecurityEventDetailsDrawer
        event={selectedEvent}
        loading={loadingDetail}
        onClose={() => {
          setSelectedEvent(null)
          if (deepLinkId) setSearchParams({})
        }}
      />
    </div>
  )
}
