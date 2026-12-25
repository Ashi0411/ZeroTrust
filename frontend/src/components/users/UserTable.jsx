import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react'
import { cx } from '../../utils/cx'
import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

const pageSizeOptions = [8, 12, 20]

function formatTimestamp(iso) {
  if (!iso) return 'Never'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })
}

function ActionButton({ label, onClick, disabled, tone = 'default', children }) {
  const tones = {
    default: 'text-muted hover:bg-navy-800 hover:text-ink',
    cyan: 'text-muted hover:bg-cyan-400/15 hover:text-cyan-300',
    emerald: 'text-muted hover:bg-emerald-400/15 hover:text-emerald-300',
    amber: 'text-muted hover:bg-amber-400/15 hover:text-amber-300',
    rose: 'text-muted hover:bg-rose-500/15 hover:text-rose-300',
  }

  return (
    <button
      type="button"
      data-no-row-click
      disabled={disabled}
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
      className={cx(
        'flex size-8 cursor-pointer items-center justify-center rounded-lg border border-transparent transition-colors',
        tones[tone],
        'disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted',
      )}
    >
      {children}
    </button>
  )
}

export default function UserTable({
  users,
  totalFiltered,
  page,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  sortBy,
  sortOrder,
  onSortColumn,
  loading,
  isAdmin,
  currentUserId,
  hasActiveFilters,
  onResetFilters,
  onViewDetails,
  onEdit,
  onManageRoles,
  onActivate,
  onDeactivate,
  onDelete,
}) {
  const startIndex = totalFiltered === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, totalFiltered)

  const columns = [
    {
      key: 'full_name',
      label: 'User',
      sortable: true,
      sortKey: 'full_name',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-ink">{row.full_name}</p>
          <p className="truncate font-mono text-[11px] text-faint">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'department',
      label: 'Department',
      sortable: true,
      sortKey: 'department',
      render: (row) => <span className="text-xs text-muted">{row.department || 'Unassigned'}</span>,
    },
    {
      key: 'roles',
      label: 'IAM Roles',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.roles ?? []).length > 0 ? (
            row.roles.map((role) => (
              <span
                key={role.id}
                className="rounded border border-cyan-400/25 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300"
              >
                {role.name}
              </span>
            ))
          ) : (
            <span className="text-xs text-faint">None</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortKey: 'status',
      render: (row) => <StatusBadge value={row.status} dot />,
    },
    {
      key: 'mfa_enabled',
      label: 'MFA',
      render: (row) => <StatusBadge value={row.mfa_enabled ? 'Active' : 'Pending'} />,
    },
    {
      key: 'last_login_at',
      label: 'Last Login (UTC)',
      sortable: true,
      sortKey: 'last_login_at',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-[11px] text-muted">
          {formatTimestamp(row.last_login_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => {
        const isSelf = row.id === currentUserId
        return (
          <div className="flex items-center justify-end gap-0.5" data-no-row-click>
            <ActionButton
              label={`View profile for ${row.full_name}`}
              onClick={() => onViewDetails(row)}
            >
              <Eye className="size-4" aria-hidden="true" />
            </ActionButton>
            {isAdmin && (
              <>
                <ActionButton
                  label={`Edit ${row.full_name}`}
                  tone="cyan"
                  onClick={() => onEdit(row)}
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                </ActionButton>
                <ActionButton
                  label={`Assign IAM roles for ${row.full_name}`}
                  tone="cyan"
                  onClick={() => onManageRoles(row)}
                >
                  <ShieldCheck className="size-4" aria-hidden="true" />
                </ActionButton>
                {row.status === 'ACTIVE' ? (
                  <ActionButton
                    label={
                      isSelf
                        ? 'Cannot deactivate your own account'
                        : `Deactivate ${row.full_name}`
                    }
                    disabled={isSelf}
                    tone="amber"
                    onClick={() => onDeactivate(row)}
                  >
                    <UserMinus className="size-4" aria-hidden="true" />
                  </ActionButton>
                ) : (
                  <ActionButton
                    label={`Activate ${row.full_name}`}
                    tone="emerald"
                    onClick={() => onActivate(row)}
                  >
                    <UserCheck className="size-4" aria-hidden="true" />
                  </ActionButton>
                )}
                <ActionButton
                  label={isSelf ? 'Cannot delete your own account' : `Delete ${row.full_name}`}
                  disabled={isSelf}
                  tone="rose"
                  onClick={() => onDelete(row)}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </ActionButton>
              </>
            )}
          </div>
        )
      },
    },
  ]

  const emptyState = (
    <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
        <Users className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-ink">
        {hasActiveFilters ? 'No matching users found' : 'No enterprise users found'}
      </p>
      <p className="mt-1 text-xs leading-5 text-faint">
        {hasActiveFilters
          ? 'No users match the active search query, role, department, or status filters.'
          : 'Create the first user account to populate the directory.'}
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
      title="Enterprise User Directory"
      description={
        isAdmin
          ? 'Select a row to inspect user details, modify account status, or assign existing IAM roles.'
          : 'Read-only directory view. Contact an Admin to create users or modify role assignments.'
      }
    >
      <DataTable
        columns={columns}
        rows={users}
        minWidthClass="min-w-[1040px]"
        loading={loading}
        skeletonRows={pageSize > 8 ? 8 : pageSize}
        onRowClick={onViewDetails}
        sortBy={sortBy}
        sortDirection={sortOrder}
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

          <nav aria-label="User table pagination" className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-navy-950 px-2.5 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Prev
            </button>

            {Array.from({ length: Math.max(1, totalPages) }, (_, i) => i + 1).map((pageNumber) => {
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
