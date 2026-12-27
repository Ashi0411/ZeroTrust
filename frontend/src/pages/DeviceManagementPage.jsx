import { Plus, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import DeviceDetailsDrawer from '../components/devices/DeviceDetailsDrawer'
import DeviceFiltersBar from '../components/devices/DeviceFiltersBar'
import DeviceInventoryTable from '../components/devices/DeviceInventoryTable'
import DeviceRegisterModal from '../components/devices/DeviceRegisterModal'
import DeviceSummaryCards from '../components/devices/DeviceSummaryCards'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { ErrorState } from '../components/ui/StateFeedback'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import {
  approveDevice,
  getDeviceById,
  getDeviceSummaryCounts,
  listDevices,
  registerDevice,
  revokeDevice,
  untrustDevice,
} from '../services/deviceService'
import { cx } from '../utils/cx'

function getActionDialogConfig(pendingAction) {
  if (!pendingAction) return null
  const { type, device } = pendingAction

  const baseDetails = [
    { label: 'Device', value: device.name },
    { label: 'Owner', value: device.owner?.email || device.user_id },
    { label: 'Current status', value: device.trust_status },
  ]

  if (type === 'approve') {
    return {
      title: `Approve device ${device.name}?`,
      description:
        'Approving marks this endpoint TRUSTED in PostgreSQL so it satisfies trusted-device Zero Trust policies.',
      confirmLabel: 'Approve device',
      tone: 'emerald',
      details: [...baseDetails, { label: 'New status', value: 'TRUSTED' }],
      reasonPlaceholder: 'e.g. Verified employee workstation identity…',
    }
  }

  if (type === 'untrust') {
    return {
      title: `Mark ${device.name} as Untrusted?`,
      description:
        'Marking this endpoint UNTRUSTED downgrades its trust score and triggers elevated contextual risk.',
      confirmLabel: 'Mark untrusted',
      tone: 'amber',
      details: [...baseDetails, { label: 'New status', value: 'UNTRUSTED' }],
      reasonPlaceholder: 'e.g. Unrecognized browser change or posture drift…',
    }
  }

  return {
    title: `Revoke device ${device.name}?`,
    description:
      'Revoking sets status to REVOKED, invalidates all bound sessions, and causes the PDP to mandatorily DENY access.',
    confirmLabel: 'Revoke device',
    tone: 'rose',
    details: [...baseDetails, { label: 'New status', value: 'REVOKED' }],
    reasonPlaceholder: 'e.g. Lost or compromised endpoint…',
  }
}

export default function DeviceManagementPage() {
  const { hasAnyRole } = useAuth()
  const { notify } = useToast()
  const canManage = hasAnyRole('Admin', 'Security Analyst')

  const [devices, setDevices] = useState([])
  const [totalFiltered, setTotalFiltered] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [counts, setCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [osFilter, setOsFilter] = useState('all')
  const [sortBy, setSortBy] = useState('last_seen_at')
  const [sortDirection, setSortDirection] = useState('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [refreshTick, setRefreshTick] = useState(0)

  const [selectedDevice, setSelectedDevice] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [pendingAction, setPendingAction] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      listDevices({
        search,
        trustStatus: statusFilter,
        osFamily: osFilter,
        sortBy,
        sortOrder: sortDirection,
        page,
        pageSize,
      }),
      getDeviceSummaryCounts(),
    ])
      .then(([listData, summaryCounts]) => {
        if (!active) return
        setDevices(listData.items ?? [])
        setTotalFiltered(listData.total ?? 0)
        setTotalPages(listData.total_pages ?? 0)
        setCounts(summaryCounts)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load devices from /api/devices. Ensure FastAPI is running and you are authenticated.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [search, statusFilter, osFilter, sortBy, sortDirection, page, pageSize, refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  async function handleInspectDevice(device) {
    setSelectedDevice(device)
    setLoadingDetail(true)
    try {
      const detail = await getDeviceById(device.id)
      setSelectedDevice(detail)
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Unable to load full device history',
        message: err instanceof Error ? err.message : 'Request failed.',
      })
    } finally {
      setLoadingDetail(false)
    }
  }

  async function handleRegisterDevice(payload) {
    setBusy(true)
    try {
      const created = await registerDevice(payload)
      setRegisterOpen(false)
      notify({
        tone: 'success',
        title: 'Device registered',
        message: `${created.name} enrolled in ${created.trust_status} status.`,
      })
      triggerReload()
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmAction(reason) {
    if (!pendingAction) return
    const { type, device } = pendingAction
    setBusy(true)
    try {
      let updated
      if (type === 'approve') {
        updated = await approveDevice(device.id, reason)
        notify({ tone: 'success', title: 'Device approved', message: `${updated.name} is now TRUSTED.` })
      } else if (type === 'untrust') {
        updated = await untrustDevice(device.id, reason)
        notify({
          tone: 'warning',
          title: 'Device marked untrusted',
          message: `${updated.name} moved to UNTRUSTED.`,
        })
      } else {
        updated = await revokeDevice(device.id, reason)
        notify({
          tone: 'warning',
          title: 'Device revoked',
          message: `${updated.name} revoked and active sessions invalidated.`,
        })
      }

      if (selectedDevice?.id === updated.id) {
        setSelectedDevice(updated)
      }
      setPendingAction(null)
      triggerReload()
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Device action failed',
        message: err instanceof Error ? err.message : 'Unable to update device trust.',
      })
    } finally {
      setBusy(false)
    }
  }

  const hasActiveFilters = search.trim() !== '' || statusFilter !== 'all' || osFilter !== 'all'
  const dialogConfig = getActionDialogConfig(pendingAction)

  function handleSortColumn(field) {
    if (sortBy === field) {
      setSortDirection((cur) => (cur === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortBy(field)
      setSortDirection('desc')
    }
    setPage(1)
  }

  function handleResetFilters() {
    setSearch('')
    setStatusFilter('all')
    setOsFilter('all')
    setPage(1)
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-4">
        <ErrorState
          title="Device inventory unavailable"
          message={loadError}
          onRetry={triggerReload}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-faint">
          <span className="mr-2 rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Live API
          </span>
          Authoritative FastAPI Device Trust (`/api/devices`) · Simulated endpoint posture flagged explicitly
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={triggerReload}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:opacity-50"
          >
            <RefreshCw className={cx('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setRegisterOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-semibold text-navy-950 hover:bg-cyan-300"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Register device
          </button>
        </div>
      </div>

      <DeviceSummaryCards
        counts={counts}
        loading={loading}
        activeStatus={statusFilter}
        onSelectStatus={(next) => {
          setStatusFilter(next)
          setPage(1)
        }}
      />

      <DeviceFiltersBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val)
          setPage(1)
        }}
        statusFilter={statusFilter}
        onStatusChange={(val) => {
          setStatusFilter(val)
          setPage(1)
        }}
        osFilter={osFilter}
        onOsChange={(val) => {
          setOsFilter(val)
          setPage(1)
        }}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortSelect={(field, dir) => {
          setSortBy(field)
          setSortDirection(dir)
          setPage(1)
        }}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        totalMatched={totalFiltered}
        totalDevices={counts?.total ?? totalFiltered}
      />

      <DeviceInventoryTable
        devices={devices}
        totalFiltered={totalFiltered}
        page={page}
        totalPages={totalPages}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortColumn={handleSortColumn}
        loading={loading}
        canManage={canManage}
        selectedDeviceId={selectedDevice?.id ?? null}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        onViewDetails={handleInspectDevice}
        onApprove={(device) => setPendingAction({ type: 'approve', device })}
        onUntrust={(device) => setPendingAction({ type: 'untrust', device })}
        onRevoke={(device) => setPendingAction({ type: 'revoke', device })}
      />

      <DeviceDetailsDrawer
        device={selectedDevice}
        loadingDetail={loadingDetail}
        canManage={canManage}
        disableEscape={Boolean(pendingAction)}
        onClose={() => setSelectedDevice(null)}
        onApprove={(device) => setPendingAction({ type: 'approve', device })}
        onUntrust={(device) => setPendingAction({ type: 'untrust', device })}
        onRevoke={(device) => setPendingAction({ type: 'revoke', device })}
      />

      <DeviceRegisterModal
        open={registerOpen}
        busy={busy}
        onSubmit={handleRegisterDevice}
        onClose={() => {
          if (!busy) setRegisterOpen(false)
        }}
      />

      <ConfirmDialog
        open={Boolean(dialogConfig)}
        title={dialogConfig?.title ?? ''}
        description={dialogConfig?.description ?? ''}
        confirmLabel={dialogConfig?.confirmLabel ?? 'Confirm'}
        tone={dialogConfig?.tone ?? 'amber'}
        details={dialogConfig?.details ?? []}
        showReasonInput
        reasonPlaceholder={dialogConfig?.reasonPlaceholder}
        busy={busy}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!busy) setPendingAction(null)
        }}
      />
    </div>
  )
}
