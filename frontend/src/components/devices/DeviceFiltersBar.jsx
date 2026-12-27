import { ArrowUpDown, Filter, RotateCcw, Search, X } from 'lucide-react'
import {
  DEVICE_OS_FAMILIES,
  DEVICE_STATUS_LABELS,
  DEVICE_TRUST_STATUSES,
} from '../../config/deviceConfig'
import SegmentedControl from '../ui/SegmentedControl'

const statusOptions = [
  { id: 'all', label: 'All' },
  ...DEVICE_TRUST_STATUSES.map((status) => ({
    id: status,
    label: DEVICE_STATUS_LABELS[status] ?? status,
  })),
]

const sortOptions = [
  { value: 'last_seen_at:desc', label: 'Last seen: Newest' },
  { value: 'last_seen_at:asc', label: 'Last seen: Oldest' },
  { value: 'trust_score:desc', label: 'Trust score: Highest' },
  { value: 'trust_score:asc', label: 'Trust score: Lowest' },
  { value: 'name:asc', label: 'Name: A → Z' },
]

export default function DeviceFiltersBar({
  search,
  onSearchChange,
  statusFilter,
  onStatusChange,
  osFilter,
  onOsChange,
  sortBy,
  sortDirection,
  onSortSelect,
  hasActiveFilters,
  onResetFilters,
  totalMatched,
  totalDevices,
}) {
  const sortValue = `${sortBy}:${sortDirection}`

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-navy-900 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search by device name, UUID, IP, or owner…"
            aria-label="Search devices"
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
            label="Filter by trust status"
            value={statusFilter}
            options={statusOptions}
            onChange={onStatusChange}
          />

          <div className="relative flex items-center">
            <Filter
              className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
              aria-hidden="true"
            />
            <select
              aria-label="Filter by operating system"
              value={osFilter}
              onChange={(event) => onOsChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All OS</option>
              {DEVICE_OS_FAMILIES.map((osFamily) => (
                <option key={osFamily} value={osFamily}>
                  {osFamily}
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
              aria-label="Sort devices"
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
          <span className="font-mono text-ink">{totalDevices}</span> registered endpoints
          {statusFilter !== 'all' && (
            <>
              {' '}· Status: <span className="text-muted">{statusFilter}</span>
            </>
          )}
          {osFilter !== 'all' && (
            <>
              {' '}· OS: <span className="text-muted">{osFilter}</span>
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
