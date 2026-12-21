import { ArrowUpDown, Filter, RotateCcw, Search, X } from 'lucide-react'
import {
  ACTIVITY_TYPES,
  ANOMALY_SEVERITIES,
  INVESTIGATION_STATUSES,
} from '../../data/behaviourAnalytics'
import SegmentedControl from '../ui/SegmentedControl'

const severityOptions = [
  { id: 'all', label: 'All' },
  ...ANOMALY_SEVERITIES.map((severity) => ({ id: severity, label: severity })),
]

const sortOptions = [
  { value: 'detectedAt:desc', label: 'Timestamp: Newest' },
  { value: 'detectedAt:asc', label: 'Timestamp: Oldest' },
  { value: 'anomalyScore:desc', label: 'Anomaly score: Highest' },
  { value: 'anomalyScore:asc', label: 'Anomaly score: Lowest' },
]

export default function BehaviourFiltersBar({
  search,
  onSearchChange,
  severityFilter,
  onSeverityChange,
  activityTypeFilter,
  onActivityTypeChange,
  statusFilter,
  onStatusChange,
  sortBy,
  sortDirection,
  onSortSelect,
  hasActiveFilters,
  onResetFilters,
  totalMatched,
  totalAnomalies,
}) {
  const sortValue = `${sortBy}:${sortDirection}`

  return (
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
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search by username or anomaly ID…"
            aria-label="Search anomalies by username or anomaly ID"
            className="w-full rounded-lg border border-line bg-navy-950 py-2 pl-9 pr-9 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search query"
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
            onChange={onSeverityChange}
          />

          <div className="relative flex items-center">
            <Filter
              className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
              aria-hidden="true"
            />
            <select
              aria-label="Filter by activity type"
              value={activityTypeFilter}
              onChange={(event) => onActivityTypeChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All activity types</option>
              {ACTIVITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center">
            <Filter
              className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
              aria-hidden="true"
            />
            <select
              aria-label="Filter by investigation status"
              value={statusFilter}
              onChange={(event) => onStatusChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All statuses</option>
              {INVESTIGATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center">
            <ArrowUpDown
              className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
              aria-hidden="true"
            />
            <select
              aria-label="Sort anomalies"
              value={sortValue}
              onChange={(event) => {
                const [nextField, nextDirection] = event.target.value.split(':')
                onSortSelect(nextField, nextDirection)
              }}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-xs">
        <p className="text-faint">
          Showing <span className="font-mono text-ink">{totalMatched}</span> of{' '}
          <span className="font-mono text-ink">{totalAnomalies}</span> simulated anomalies
          {severityFilter !== 'all' && (
            <>
              {' '}· Severity: <span className="text-muted">{severityFilter}</span>
            </>
          )}
          {activityTypeFilter !== 'all' && (
            <>
              {' '}· Scenario: <span className="text-muted">{activityTypeFilter}</span>
            </>
          )}
          {statusFilter !== 'all' && (
            <>
              {' '}· Status: <span className="text-muted">{statusFilter}</span>
            </>
          )}
        </p>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-cyan-300 hover:bg-navy-800 hover:text-cyan-200"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset filters
          </button>
        )}
      </div>
    </div>
  )
}
