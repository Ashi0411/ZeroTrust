import { ArrowUpDown, Filter, RotateCcw, Search, ShieldCheck, X } from 'lucide-react'
import { USER_DEPARTMENTS, USER_STATUSES } from '../../data/usersFallback'
import SegmentedControl from '../ui/SegmentedControl'

const statusOptions = [
  { id: 'all', label: 'All' },
  ...USER_STATUSES.map((s) => ({
    id: s,
    label: s.charAt(0) + s.slice(1).toLowerCase(),
  })),
]

const sortOptions = [
  { value: 'created_at:desc', label: 'Created: Newest' },
  { value: 'created_at:asc', label: 'Created: Oldest' },
  { value: 'full_name:asc', label: 'Name: A → Z' },
  { value: 'full_name:desc', label: 'Name: Z → A' },
  { value: 'email:asc', label: 'Email: A → Z' },
  { value: 'last_login_at:desc', label: 'Last login: Recent' },
]

export default function UserFiltersBar({
  search,
  onSearchChange,
  statusFilter,
  onStatusChange,
  departmentFilter,
  onDepartmentChange,
  roleFilter,
  onRoleChange,
  rolesCatalog = [],
  sortBy,
  sortOrder,
  onSortSelect,
  hasActiveFilters,
  onResetFilters,
  totalMatched,
  totalUsers,
}) {
  const sortValue = `${sortBy}:${sortOrder}`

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
            placeholder="Search by full name or email…"
            aria-label="Search users by name or email"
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
            label="Filter by account status"
            value={statusFilter}
            options={statusOptions}
            onChange={onStatusChange}
          />

          <div className="relative flex items-center">
            <ShieldCheck
              className="pointer-events-none absolute left-2.5 size-3.5 text-faint"
              aria-hidden="true"
            />
            <select
              aria-label="Filter by IAM role"
              value={roleFilter}
              onChange={(event) => onRoleChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All roles</option>
              {rolesCatalog.map((role) => (
                <option key={role.id} value={role.name}>
                  {role.name}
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
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(event) => onDepartmentChange(event.target.value)}
              className="cursor-pointer rounded-lg border border-line bg-navy-950 py-1.5 pl-8 pr-7 text-xs font-medium text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="all">All departments</option>
              {USER_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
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
              aria-label="Sort users"
              value={sortValue}
              onChange={(event) => {
                const [nextField, nextOrder] = event.target.value.split(':')
                onSortSelect(nextField, nextOrder)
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
          <span className="font-mono text-ink">{totalUsers}</span> enterprise users
          {statusFilter !== 'all' && (
            <>
              {' '}· Status: <span className="text-muted">{statusFilter}</span>
            </>
          )}
          {roleFilter !== 'all' && (
            <>
              {' '}· Role: <span className="text-muted">{roleFilter}</span>
            </>
          )}
          {departmentFilter !== 'all' && (
            <>
              {' '}· Dept: <span className="text-muted">{departmentFilter}</span>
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
