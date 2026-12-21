import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import DeviceDetailsDrawer from '../components/devices/DeviceDetailsDrawer'
import DeviceFiltersBar from '../components/devices/DeviceFiltersBar'
import DeviceInventoryTable from '../components/devices/DeviceInventoryTable'
import DeviceSummaryCards from '../components/devices/DeviceSummaryCards'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Panel from '../components/ui/Panel'
import { env } from '../config/env'
import {
  approveDevice,
  blockDevice,
  listDevices,
  resetMockDevices,
  revokeDeviceTrust,
} from '../services/deviceService'
import { cx } from '../utils/cx'

function getActionDialogConfig(pendingAction) {
  if (!pendingAction) return null
  const { type, device } = pendingAction

  const baseDetails = [
    { label: 'Device', value: device.name },
    { label: 'Device ID', value: device.id },
    { label: 'Assigned user', value: device.assignedUser.username },
  ]

  if (type === 'approve') {
    return {
      title: `Approve device ${device.name}?`,
      description:
        'Approving this endpoint marks it as Trusted in the inventory so it satisfies trusted-device access policies.',
      confirmLabel: 'Approve device',
      tone: 'emerald',
      details: [
        ...baseDetails,
        { label: 'Status change', value: `${device.trustStatus} → Trusted` },
      ],
      footnote:
        'Mock frontend state only: approving updates local UI state and does not enforce real endpoint trust.',
      reasonPlaceholder: 'e.g. Verified MDM certificate and owner identity…',
    }
  }

  if (type === 'revoke') {
    return {
      title: `Revoke trust for ${device.name}?`,
      description:
        'Revoking device trust removes verified status and moves this endpoint to Unverified until an administrator re-approves it.',
      confirmLabel: 'Revoke trust',
      tone: 'amber',
      details: [
        ...baseDetails,
        { label: 'Status change', value: `${device.trustStatus} → Unverified` },
      ],
      footnote:
        'Mock frontend state only: revoking trust updates local UI state and does not terminate live sessions.',
      reasonPlaceholder: 'e.g. Posture drift observed; require re-verification…',
    }
  }

  return {
    title: `Block device ${device.name}?`,
    description:
      'Blocking this endpoint quarantines it from Zero Trust policy evaluations and lowers its simulated trust score.',
    confirmLabel: 'Block device',
    tone: 'rose',
    details: [
      ...baseDetails,
      { label: 'Status change', value: `${device.trustStatus} → Blocked` },
    ],
    footnote:
      'Mock frontend state only: blocking updates local UI state and does not perform real network enforcement.',
    reasonPlaceholder: 'e.g. Suspected compromise or unmanaged endpoint…',
  }
}

export default function DeviceManagementPage() {
  const [devices, setDevices] = useState([])
  const [snapshotMeta, setSnapshotMeta] = useState({ generatedAt: '', source: 'mock' })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [osFilter, setOsFilter] = useState('all')
  const [sortBy, setSortBy] = useState('lastActiveAt')
  const [sortDirection, setSortDirection] = useState('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)

  const [selectedDeviceId, setSelectedDeviceId] = useState(null)
  const [pendingAction, setPendingAction] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [hasMockMutations, setHasMockMutations] = useState(false)

  const fetchInventory = useCallback(async ({ delayMs = 180 } = {}) => {
    setLoading(true)
    setLoadError(null)
    try {
      const response = await listDevices({ delayMs })
      setDevices(response.devices ?? [])
      setSnapshotMeta({
        generatedAt: response.generatedAt ?? '',
        source: response.source ?? (env.useApi ? 'live' : 'mock'),
      })
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load the device trust inventory.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    listDevices({ delayMs: 180 })
      .then((response) => {
        if (!active) return
        setDevices(response.devices ?? [])
        setSnapshotMeta({
          generatedAt: response.generatedAt ?? '',
          source: response.source ?? (env.useApi ? 'live' : 'mock'),
        })
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load the device trust inventory.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!feedback) return undefined
    const timer = setTimeout(() => setFeedback(null), 5000)
    return () => clearTimeout(timer)
  }, [feedback])

  const filteredAndSortedDevices = useMemo(() => {
    const query = search.trim().toLowerCase()

    const filtered = devices.filter((device) => {
      if (statusFilter !== 'all' && device.trustStatus !== statusFilter) {
        return false
      }
      if (osFilter !== 'all' && device.osFamily !== osFilter) {
        return false
      }
      if (!query) return true

      return (
        device.name.toLowerCase().includes(query) ||
        device.id.toLowerCase().includes(query) ||
        device.assignedUser.username.toLowerCase().includes(query) ||
        device.assignedUser.fullName.toLowerCase().includes(query) ||
        device.ipAddress.toLowerCase().includes(query)
      )
    })

    return [...filtered].sort((a, b) => {
      let comparison = 0
      if (sortBy === 'trustScore') {
        comparison = a.trustScore - b.trustScore
      } else {
        comparison = Date.parse(a.lastActiveAt) - Date.parse(b.lastActiveAt)
      }
      return sortDirection === 'asc' ? comparison : -comparison
    })
  }, [devices, search, statusFilter, osFilter, sortBy, sortDirection])

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedDevices.length / pageSize))
  const safePage = Math.min(page, totalPages)

  const paginatedDevices = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredAndSortedDevices.slice(start, start + pageSize)
  }, [filteredAndSortedDevices, safePage, pageSize])

  const selectedDevice = useMemo(
    () => devices.find((device) => device.id === selectedDeviceId) ?? null,
    [devices, selectedDeviceId],
  )

  const hasActiveFilters = search.trim() !== '' || statusFilter !== 'all' || osFilter !== 'all'

  function handleSearchChange(value) {
    setSearch(value)
    setPage(1)
  }

  function handleStatusChange(value) {
    setStatusFilter(value)
    setPage(1)
  }

  function handleOsChange(value) {
    setOsFilter(value)
    setPage(1)
  }

  function handleSortSelect(nextField, nextDirection) {
    setSortBy(nextField)
    setSortDirection(nextDirection)
    setPage(1)
  }

  function handleSortColumn(field) {
    if (sortBy === field) {
      setSortDirection((current) => (current === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortBy(field)
      setSortDirection('desc')
    }
    setPage(1)
  }

  function handlePageSizeChange(nextSize) {
    setPageSize(nextSize)
    setPage(1)
  }

  function handleResetFilters() {
    setSearch('')
    setStatusFilter('all')
    setOsFilter('all')
    setPage(1)
  }

  async function handleConfirmAction(reason) {
    if (!pendingAction) return
    const { type, device } = pendingAction
    setActionBusy(true)

    try {
      let updated
      let summaryText

      if (type === 'approve') {
        updated = await approveDevice(device.id, reason)
        summaryText = `Approved ${updated.name} — status set to Trusted (mock state).`
      } else if (type === 'revoke') {
        updated = await revokeDeviceTrust(device.id, reason)
        summaryText = `Revoked trust for ${updated.name} — moved to Unverified (mock state).`
      } else {
        updated = await blockDevice(device.id, reason)
        summaryText = `Blocked ${updated.name} — quarantined from access decisions (mock state).`
      }

      setDevices((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      setHasMockMutations(true)
      setFeedback({ tone: 'success', message: summaryText })
      setPendingAction(null)
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to complete the device action.',
      })
    } finally {
      setActionBusy(false)
    }
  }

  function handleResetMockInventory() {
    const fresh = resetMockDevices()
    setDevices(fresh)
    setHasMockMutations(false)
    setFeedback({
      tone: 'success',
      message: 'Restored simulated mock device inventory to its initial snapshot.',
    })
  }

  const dialogConfig = getActionDialogConfig(pendingAction)

  if (loadError) {
    return (
      <Panel
        title="Device inventory unavailable"
        description="The console could not load registered endpoints from the device service."
      >
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/15 text-rose-300">
              <AlertTriangle className="size-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium text-ink">Failed to fetch device trust records</p>
              <p className="mt-1 text-xs text-muted">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => fetchInventory({ delayMs: 220 })}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-ink hover:border-line-strong hover:bg-navy-800"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      </Panel>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-faint">
          <span className="mr-2 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
            {env.useApi ? 'Live' : 'Mock'}
          </span>
          {snapshotMeta.generatedAt ? `Snapshot ${snapshotMeta.generatedAt} · ` : ''}
          Simulated device posture &amp; local mock state
        </p>

        <div className="flex items-center gap-2">
          {!env.useApi && hasMockMutations && (
            <button
              type="button"
              onClick={handleResetMockInventory}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset mock state
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => fetchInventory({ delayMs: 220 })}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={cx('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={cx(
            'flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs',
            feedback.tone === 'error'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
          )}
        >
          <div className="flex items-center gap-2.5">
            {feedback.tone === 'error' ? (
              <AlertTriangle className="size-4 shrink-0 text-rose-300" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-300" aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="cursor-pointer rounded p-1 text-current/80 hover:bg-white/10 hover:text-current"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <DeviceSummaryCards
        devices={devices}
        loading={loading}
        activeStatus={statusFilter}
        onSelectStatus={handleStatusChange}
      />

      <DeviceFiltersBar
        search={search}
        onSearchChange={handleSearchChange}
        statusFilter={statusFilter}
        onStatusChange={handleStatusChange}
        osFilter={osFilter}
        onOsChange={handleOsChange}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortSelect={handleSortSelect}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        totalMatched={filteredAndSortedDevices.length}
        totalDevices={devices.length}
      />

      <DeviceInventoryTable
        devices={paginatedDevices}
        totalFiltered={filteredAndSortedDevices.length}
        page={safePage}
        totalPages={totalPages}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={handlePageSizeChange}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortColumn={handleSortColumn}
        loading={loading}
        selectedDeviceId={selectedDeviceId}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        onViewDetails={(device) => setSelectedDeviceId(device.id)}
        onApprove={(device) => setPendingAction({ type: 'approve', device })}
        onRevoke={(device) => setPendingAction({ type: 'revoke', device })}
        onBlock={(device) => setPendingAction({ type: 'block', device })}
      />

      <DeviceDetailsDrawer
        device={selectedDevice}
        disableEscape={Boolean(pendingAction)}
        onClose={() => setSelectedDeviceId(null)}
        onApprove={(device) => setPendingAction({ type: 'approve', device })}
        onRevoke={(device) => setPendingAction({ type: 'revoke', device })}
        onBlock={(device) => setPendingAction({ type: 'block', device })}
      />

      <ConfirmDialog
        open={Boolean(dialogConfig)}
        title={dialogConfig?.title ?? ''}
        description={dialogConfig?.description ?? ''}
        confirmLabel={dialogConfig?.confirmLabel ?? 'Confirm'}
        tone={dialogConfig?.tone ?? 'amber'}
        details={dialogConfig?.details ?? []}
        footnote={dialogConfig?.footnote}
        showReasonInput
        reasonPlaceholder={dialogConfig?.reasonPlaceholder}
        busy={actionBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!actionBusy) setPendingAction(null)
        }}
      />
    </div>
  )
}
