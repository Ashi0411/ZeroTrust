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

function formatUtc(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })
}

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
  canManage,
  selectedDeviceId,
  hasActiveFilters,
  onResetFilters,
  onViewDetails,
  onApprove,
  onUntrust,
  onRevoke,
}) {
  const startIndex = totalFiltered === 0 ? 0 : (page - 1) * pageSize + 1
  const endIndex = Math.min(page * pageSize, totalFiltered)

  const columns = [
    {
      key: 'name',
      label: 'Device',
      sortable: true,
      sortKey: 'name',
      render: (row) => {
        const DeviceIcon = deviceIcons[row.device_type] ?? MonitorSmartphone
        return (
          <div className="flex items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-navy-850 text-cyan-300">
              <DeviceIcon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-medium text-ink">{row.name}</p>
              <p className="truncate font-mono text-[10px] text-faint">
                {row.device_type} · {row.client_device_uuid?.slice(0, 8)}…
              </p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'owner',
      label: 'Owner',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-ink">
            {row.owner?.email || row.user_id?.slice(0, 8)}
          </p>
          <p className="truncate text-[11px] text-faint">
            {row.owner?.department || row.owner?.full_name || 'Enterprise user'}
          </p>
        </div>
      ),
    },
    {
      key: 'os_family',
      label: 'OS & Browser',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs text-ink">{row.os_version || row.os_family}</p>
          <p className="truncate text-[11px] text-faint">{row.browser || 'Unknown browser'}</p>
        </div>
      ),
    },
    {
      key: 'ip_address',
      label: 'IP & Zone',
      render: (row) => (
        <div className="min-w-0">
          <p className="font-mono text-xs text-ink">{row.ip_address || '—'}</p>
          <p className="truncate text-[11px] text-faint">{row.network_zone || 'Observed HTTP'}</p>
        </div>
      ),
    },
    {
      key: 'trust_score',
      label: 'Trust Score',
      sortable: true,
      sortKey: 'trust_score',
      render: (row) => <TrustScoreBar score={row.trust_score} className="w-28" />,
    },
    {
      key: 'trust_status',
      label: 'Trust Status',
      render: (row) => <StatusBadge value={row.trust_status} dot />,
    },
    {
      key: 'last_seen_at',
      label: 'Last Seen (UTC)',
      sortable: true,
      sortKey: 'last_seen_at',
      render: (row) => (
        <span className="whitespace-nowrap font-mono text-[11px] text-muted">
          {formatUtc(row.last_seen_at)}
        </span>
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
          {canManage && (
            <>
              <ActionIconButton
                label={
                  row.trust_status === 'TRUSTED'
                    ? `${row.name} is already trusted`
                    : `Approve device ${row.name}`
                }
                disabled={row.trust_status === 'TRUSTED'}
                tone="emerald"
                onClick={() => onApprove(row)}
              >
                <ShieldCheck className="size-4" aria-hidden="true" />
              </ActionIconButton>
              <ActionIconButton
                label={
                  row.trust_status === 'UNTRUSTED'
                    ? `${row.name} is already untrusted`
                    : `Mark ${row.name} untrusted`
                }
                disabled={row.trust_status === 'UNTRUSTED'}
                tone="amber"
                onClick={() => onUntrust(row)}
              >
                <ShieldOff className="size-4" aria-hidden="true" />
              </ActionIconButton>
              <ActionIconButton
                label={
                  row.trust_status === 'REVOKED'
                    ? `${row.name} is already revoked`
                    : `Revoke device ${row.name}`
                }
                disabled={row.trust_status === 'REVOKED'}
                tone="rose"
                onClick={() => onRevoke(row)}
              >
                <Ban className="size-4" aria-hidden="true" />
              </ActionIconButton>
            </>
          )}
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
        {hasActiveFilters ? 'No matching devices found' : 'No registered devices yet'}
      </p>
      <p className="mt-1 text-xs leading-5 text-faint">
        {hasActiveFilters
          ? 'No endpoints match the active search query or trust filters.'
          : 'Register your current browser device to enroll it in the Zero Trust inventory.'}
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
      description="Authoritative backend trust records (`/api/devices`). Select any row to view posture and verification history."
      action={
        <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
          Backend Authoritative
        </span>
      }
    >
      <DataTable
        columns={columns}
        rows={devices}
        minWidthClass="min-w-[1060px]"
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

            {Array.from({ length: Math.max(1, totalPages) }, (_, index) => index + 1).map(
              (pageNumber) => {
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
              },
            )}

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
