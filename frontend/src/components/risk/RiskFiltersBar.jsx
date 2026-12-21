import { ArrowUpDown, Calendar, Filter, RotateCcw, Search, X } from 'lucide-react'
import { ACCESS_DECISIONS, RISK_LEVELS } from '../../data/riskAssessments'
import SegmentedControl from '../ui/SegmentedControl'

const riskLevelOptions = [
  { id: 'all', label: 'All' },
  ...RISK_LEVELS.map((level) => ({ id: level, label: level })),
]

const decisionLabels = {
  ALLOW: 'ALLOW',
  STEP_UP_MFA: 'STEP-UP MFA',
  DENY: 'DENY',
}

const datePresetOptions = [
  { value: 'all', label: 'All dates' },
  { value: '24h', label: 'Last 24 hours' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'custom', label: 'Custom range' },
]

const sortOptions = [
  { value: 'timestamp:desc', label: 'Timestamp: Newest' },
  { value: 'timestamp:asc', label: 'Timestamp: Oldest' },
  { value: 'riskScore:desc', label: 'Risk score: Highest' },
  { value: 'riskScore:asc', label: 'Risk score: Lowest' },
]

export default function RiskFiltersBar({
  search,
  onSearchChange,
  levelFilter,
  onLevelChange,
  decisionFilter,
  onDecisionChange,
  datePreset,
  onDatePresetChange,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  sortBy,
  sortDirection,
  onSortSelect,
  hasActiveFilters,
  onResetFilters,
  totalMatched,
  totalAssessments,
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
            placeholder="Search by user, device, resource, or assessment ID…"
            aria-label="Search assessments by user, device, resource, or ID"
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
            label="Filter by risk level"
            value={levelFilter}
            options={riskLevelOptions}
            onChange={onLevelChange}
          />

          <div className="relative flex items-center">
            <Filter
              className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
              aria-hidden="true"
            />
            <select
              aria-label="Filter by access decision"
              value={decisionFilter}
              onChange={(event) => onDecisionChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All decisions</option>
              {ACCESS_DECISIONS.map((decision) => (
                <option key={decision} value={decision}>
                  {decisionLabels[decision]}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center">
            <Calendar
              className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
              aria-hidden="true"
            />
            <select
              aria-label="Filter by date range"
              value={datePreset}
              onChange={(event) => onDatePresetChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              {datePresetOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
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
              aria-label="Sort assessments"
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

      {datePreset === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line/80 bg-navy-950/60 px-3 py-2.5 text-xs">
          <span className="font-medium text-muted">Custom date window (UTC):</span>
          <label className="flex items-center gap-2 text-faint">
            <span>From</span>
            <input
              type="date"
              value={startDate}
              onChange={(event) => onStartDateChange(event.target.value)}
              className="rounded-md border border-line bg-navy-900 px-2 py-1 font-mono text-xs text-ink focus:border-cyan-400 focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-2 text-faint">
            <span>To</span>
            <input
              type="date"
              value={endDate}
              onChange={(event) => onEndDateChange(event.target.value)}
              className="rounded-md border border-line bg-navy-900 px-2 py-1 font-mono text-xs text-ink focus:border-cyan-400 focus:outline-none"
            />
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-xs">
        <p className="text-faint">
          Showing <span className="font-mono text-ink">{totalMatched}</span> of{' '}
          <span className="font-mono text-ink">{totalAssessments}</span> mock assessments
          {levelFilter !== 'all' && (
            <>
              {' '}· Level: <span className="text-muted">{levelFilter}</span>
            </>
          )}
          {decisionFilter !== 'all' && (
            <>
              {' '}· Decision: <span className="text-muted">{decisionLabels[decisionFilter]}</span>
            </>
          )}
          {datePreset !== 'all' && (
            <>
              {' '}· Window:{' '}
              <span className="text-muted">
                {datePresetOptions.find((option) => option.value === datePreset)?.label}
              </span>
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
