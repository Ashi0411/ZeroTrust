import {
  Ban,
  ChevronLeft,
  ChevronRight,
  Eye,
  Laptop,
  Monitor,
  MonitorSmartphone,
  RotateCcw,
  Server,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Tablet,
} from 'lucide-react'
import { cx } from '../../utils/cx'
import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'
import TrustScoreBar from '../ui/TrustScoreBar'

const deviceIcons = {
  Laptop,
  Workstation: Monitor,
  Mobile: Smartphone,
  Tablet,
  Server,
}

const pageSizeOptions = [8, 12, 20]

function ActionIconButton({ label, onClick, disabled, tone = 'default', children }) {
  const tones = {
    default: 'text-muted hover:bg-navy-800 hover:text-ink',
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

export default function DeviceInventoryTable({
  devices,
  totalFiltered,
  page,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  sortBy,
  sortDirection,
  onSortColumn,
  loading,
  selectedDeviceId,
  hasActiveFilters,
  onResetFilters,
  onViewDetails,
  onApprove,
  onRevoke,
  onBlock,
}) {
  const startIndex = totalFiltered === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, totalFiltered)

  const columns = [
    {
      key: 'device',
      label: 'Device',
      render: (row) => {
        const DeviceIcon = deviceIcons[row.type] ?? MonitorSmartphone
        return (
          <div className="flex items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-navy-850 text-cyan-300">
              <DeviceIcon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-medium text-ink">{row.name}</p>
              <p className="truncate text-[11px] text-faint">{row.type}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'assignedUser',
      label: 'Assigned User',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-ink">{row.assignedUser.username}</p>
          <p className="truncate text-[11px] text-faint">{row.assignedUser.department}</p>
        </div>
      ),
    },
    {
      key: 'os',
      label: 'Operating System',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs text-ink">{row.os}</p>
          <p className="truncate text-[11px] text-faint">{row.osFamily}</p>
        </div>
      ),
    },
    {
      key: 'browser',
      label: 'Browser',
      render: (row) => <span className="text-xs text-muted">{row.browser}</span>,
    },
    {
      key: 'ipAddress',
      label: 'IP Address',
      render: (row) => (
        <div className="min-w-0">
          <p className="font-mono text-xs text-ink">{row.ipAddress}</p>
          <p className="truncate text-[11px] text-faint">{row.networkZone}</p>
        </div>
      ),
    },
    {
      key: 'trustScore',
      label: 'Trust Score',
      sortable: true,
      sortKey: 'trustScore',
      render: (row) => <TrustScoreBar score={row.trustScore} className="w-28" />,
    },
    {
      key: 'trustStatus',
      label: 'Trust Status',
      render: (row) => <StatusBadge value={row.trustStatus} dot />,
    },
    {
      key: 'lastActiveAt',
      label: 'Last Active',
      sortable: true,
      sortKey: 'lastActiveAt',
      render: (row) => (
        <div className="whitespace-nowrap">
          <p className="text-xs text-ink">{row.lastActiveRelative}</p>
          <p className="font-mono text-[10px] text-faint">{row.lastActiveDisplay}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-0.5" data-no-row-click>
          <ActionIconButton
            label={`View details for ${row.name}`}
            onClick={() => onViewDetails(row)}
          >
            <Eye className="size-4" aria-hidden="true" />
          </ActionIconButton>
          <ActionIconButton
            label={
              row.trustStatus === 'Trusted'
                ? `${row.name} is already trusted`
                : `Approve device ${row.name}`
            }
            disabled={row.trustStatus === 'Trusted'}
            tone="emerald"
            onClick={() => onApprove(row)}
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
          </ActionIconButton>
          <ActionIconButton
            label={
              row.trustStatus !== 'Trusted'
                ? `Only trusted devices can be revoked`
                : `Revoke trust for ${row.name}`
            }
            disabled={row.trustStatus !== 'Trusted'}
            tone="amber"
            onClick={() => onRevoke(row)}
          >
            <ShieldOff className="size-4" aria-hidden="true" />
          </ActionIconButton>
          <ActionIconButton
            label={
              row.trustStatus === 'Blocked'
                ? `${row.name} is already blocked`
                : `Block device ${row.name}`
            }
            disabled={row.trustStatus === 'Blocked'}
            tone="rose"
            onClick={() => onBlock(row)}
          >
            <Ban className="size-4" aria-hidden="true" />
          </ActionIconButton>
        </div>
      ),
    },
  ]

  const emptyState = (
    <div className="mx-auto flex max-w-sm flex-col items-center py-6 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
        <MonitorSmartphone className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-ink">
        {hasActiveFilters ? 'No matching devices found' : 'No registered devices'}
      </p>
      <p className="mt-1 text-xs leading-5 text-faint">
        {hasActiveFilters
          ? 'No endpoints match the active search query or trust filters. Adjust your criteria to view inventory records.'
          : 'No endpoints are currently enrolled in the device trust inventory.'}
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
      title="Device Inventory"
      description="Click any endpoint row or View Details to inspect simulated posture and recent activity."
      action={
        <span className="rounded border border-line bg-navy-950 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-faint">
          Simulated Posture · Mock State
        </span>
      }
    >
      <DataTable
        columns={columns}
        rows={devices}
        minWidthClass="min-w-[1120px]"
        loading={loading}
        skeletonRows={pageSize > 8 ? 8 : pageSize}
        selectedRowId={selectedDeviceId}
        onRowClick={onViewDetails}
        sortBy={sortBy}
        sortDirection={sortDirection}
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

          <nav aria-label="Device table pagination" className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-navy-950 px-2.5 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Prev
            </button>

            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => {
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
