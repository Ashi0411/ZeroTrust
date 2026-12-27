import { Filter, RotateCcw, Search, X } from 'lucide-react'
import {
  ANOMALY_SEVERITIES,
  ANOMALY_TYPES,
  formatAnomalyType,
} from '../../config/analyticsConfig'
import SegmentedControl from '../ui/SegmentedControl'

const severityOptions = [
  { id: 'all', label: 'All' },
  ...ANOMALY_SEVERITIES.map((severity) => ({
    id: severity,
    label: severity.charAt(0) + severity.slice(1).toLowerCase(),
  })),
]

const resolvedOptions = [
  { value: 'all', label: 'All statuses' },
  { value: 'open', label: 'Open / Active' },
  { value: 'resolved', label: 'Resolved' },
]

export default function BehaviourFiltersBar({
  search,
  onSearchChange,
  severityFilter,
  onSeverityChange,
  anomalyTypeFilter,
  onAnomalyTypeChange,
  resolvedFilter,
  onResolvedChange,
  hasActiveFilters,
  onResetFilters,
  totalMatched,
  totalAnomalies,
}) {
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
            placeholder="Search by user email, name, or anomaly description…"
            aria-label="Search anomalies"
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
              aria-label="Filter by anomaly pattern"
              value={anomalyTypeFilter}
              onChange={(event) => onAnomalyTypeChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All detection rules</option>
              {ANOMALY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {formatAnomalyType(type)}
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
              aria-label="Filter by resolution status"
              value={resolvedFilter}
              onChange={(event) => onResolvedChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              {resolvedOptions.map((option) => (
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
          <span className="font-mono text-ink">{totalAnomalies}</span> backend anomaly records
          {severityFilter !== 'all' && (
            <>
              {' '}· Severity: <span className="text-muted">{severityFilter}</span>
            </>
          )}
          {anomalyTypeFilter !== 'all' && (
            <>
              {' '}· Rule: <span className="text-muted">{formatAnomalyType(anomalyTypeFilter)}</span>
            </>
          )}
          {resolvedFilter !== 'all' && (
            <>
              {' '}· Status: <span className="text-muted">{resolvedFilter === 'open' ? 'Open' : 'Resolved'}</span>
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
