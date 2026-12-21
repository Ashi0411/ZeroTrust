import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import AnomalyDetectionTable from '../components/behaviour/AnomalyDetectionTable'
import BehaviourAnalyticsSection from '../components/behaviour/BehaviourAnalyticsSection'
import BehaviourDetailsDrawer from '../components/behaviour/BehaviourDetailsDrawer'
import BehaviourFiltersBar from '../components/behaviour/BehaviourFiltersBar'
import BehaviourSummaryCards from '../components/behaviour/BehaviourSummaryCards'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Panel from '../components/ui/Panel'
import { env } from '../config/env'
import {
  listBehaviourAnalytics,
  markAnomalyInvestigating,
  markAnomalyReviewed,
  resetMockBehaviourData,
  resolveAnomaly,
} from '../services/behaviourService'
import { cx } from '../utils/cx'

function getActionDialogConfig(pendingAction) {
  if (!pendingAction) return null
  const { type, anomaly } = pendingAction

  const baseDetails = [
    { label: 'Anomaly ID', value: anomaly.id },
    { label: 'Principal', value: anomaly.user.username },
    { label: 'Scenario', value: anomaly.activityType },
    { label: 'Score / Severity', value: `${anomaly.anomalyScore}/100 · ${anomaly.severity}` },
  ]

  if (type === 'investigate') {
    return {
      title: `Mark ${anomaly.id} as Investigating?`,
      description:
        'Assigning this anomaly to active investigation flags it in the SOC triage queue and records an audit note in the activity timeline.',
      confirmLabel: 'Mark investigating',
      tone: 'amber',
      details: [
        ...baseDetails,
        { label: 'Status change', value: `${anomaly.investigationStatus} → Investigating` },
      ],
      footnote:
        'Mock frontend state only: updates local UI state and does not trigger backend incident workflows.',
      reasonPlaceholder: 'e.g. Correlating VPN logs and verifying user travel…',
    }
  }

  if (type === 'review') {
    return {
      title: `Mark ${anomaly.id} as Reviewed?`,
      description:
        'Marks initial analyst triage complete while keeping the anomaly visible for follow-up or final closure.',
      confirmLabel: 'Mark reviewed',
      tone: 'cyan',
      details: [
        ...baseDetails,
        { label: 'Status change', value: `${anomaly.investigationStatus} → Reviewed` },
      ],
      footnote:
        'Mock frontend state only: updates local UI state and does not modify external SIEM tickets.',
      reasonPlaceholder: 'e.g. Confirmed activity context with team lead…',
    }
  }

  return {
    title: `Resolve anomaly ${anomaly.id}?`,
    description:
      'Closing this anomaly marks it Resolved in the UEBA queue and updates active behaviour alert counts.',
    confirmLabel: 'Resolve anomaly',
    tone: 'emerald',
    details: [
      ...baseDetails,
      { label: 'Status change', value: `${anomaly.investigationStatus} → Resolved` },
    ],
    footnote:
      'Mock frontend state only: resolving updates local UI state and does not modify backend baselines.',
    reasonPlaceholder: 'e.g. Benign change window confirmed or threat contained…',
  }
}

export default function BehaviourAnalyticsPage() {
  const [anomalies, setAnomalies] = useState([])
  const [loginTrends, setLoginTrends] = useState({})
  const [hourlyActivity, setHourlyActivity] = useState([])
  const [activityDistribution, setActivityDistribution] = useState([])
  const [activityCategories, setActivityCategories] = useState([])
  const [anomalyTrends, setAnomalyTrends] = useState({})
  const [monitoredUsersCount, setMonitoredUsersCount] = useState(0)
  const [snapshotMeta, setSnapshotMeta] = useState({ generatedAt: '', source: 'mock' })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [activityTypeFilter, setActivityTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('detectedAt')
  const [sortDirection, setSortDirection] = useState('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)

  const [selectedAnomalyId, setSelectedAnomalyId] = useState(null)
  const [pendingAction, setPendingAction] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [hasMockMutations, setHasMockMutations] = useState(false)

  const applyResponse = useCallback((response) => {
    setAnomalies(response.anomalies ?? [])
    setLoginTrends(response.loginTrends ?? {})
    setHourlyActivity(response.hourlyActivity ?? [])
    setActivityDistribution(response.activityDistribution ?? [])
    setActivityCategories(response.activityCategories ?? [])
    setAnomalyTrends(response.anomalyTrends ?? {})
    setMonitoredUsersCount(response.monitoredUsersCount ?? 0)
    setSnapshotMeta({
      generatedAt: response.generatedAt ?? '',
      source: response.source ?? (env.useApi ? 'live' : 'mock'),
    })
    setLoadError(null)
  }, [])

  useEffect(() => {
    let active = true

    listBehaviourAnalytics({ delayMs: 180 })
      .then((response) => {
        if (active) applyResponse(response)
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load user behaviour analytics.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [applyResponse])

  useEffect(() => {
    if (!feedback) return undefined
    const timer = setTimeout(() => setFeedback(null), 5000)
    return () => clearTimeout(timer)
  }, [feedback])

  async function handleRefresh() {
    setLoading(true)
    setLoadError(null)
    try {
      const response = await listBehaviourAnalytics({ delayMs: 220 })
      applyResponse(response)
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load user behaviour analytics.',
      )
    } finally {
      setLoading(false)
    }
  }

  const filteredAndSortedAnomalies = useMemo(() => {
    const query = search.trim().toLowerCase()

    const filtered = anomalies.filter((item) => {
      if (severityFilter !== 'all' && item.severity !== severityFilter) {
        return false
      }
      if (activityTypeFilter !== 'all' && item.activityType !== activityTypeFilter) {
        return false
      }
      if (statusFilter !== 'all' && item.investigationStatus !== statusFilter) {
        return false
      }
      if (!query) return true

      return (
        item.id.toLowerCase().includes(query) ||
        item.user.username.toLowerCase().includes(query) ||
        item.user.fullName.toLowerCase().includes(query) ||
        item.device.name.toLowerCase().includes(query)
      )
    })

    return [...filtered].sort((a, b) => {
      let comparison = 0
      if (sortBy === 'anomalyScore') {
        comparison = a.anomalyScore - b.anomalyScore
      } else {
        comparison = Date.parse(a.detectedAt) - Date.parse(b.detectedAt)
      }
      return sortDirection === 'asc' ? comparison : -comparison
    })
  }, [anomalies, search, severityFilter, activityTypeFilter, statusFilter, sortBy, sortDirection])

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedAnomalies.length / pageSize))
  const safePage = Math.min(page, totalPages)

  const paginatedAnomalies = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredAndSortedAnomalies.slice(start, start + pageSize)
  }, [filteredAndSortedAnomalies, safePage, pageSize])

  const selectedAnomaly = useMemo(
    () => anomalies.find((item) => item.id === selectedAnomalyId) ?? null,
    [anomalies, selectedAnomalyId],
  )

  const userAnomalies = useMemo(() => {
    if (!selectedAnomaly) return []
    return anomalies.filter((item) => item.user.username === selectedAnomaly.user.username)
  }, [anomalies, selectedAnomaly])

  const hasActiveFilters =
    search.trim() !== '' ||
    severityFilter !== 'all' ||
    activityTypeFilter !== 'all' ||
    statusFilter !== 'all'

  function handleSearchChange(value) {
    setSearch(value)
    setPage(1)
  }

  function handleSeverityChange(value) {
    setSeverityFilter(value)
    setPage(1)
  }

  function handleActivityTypeChange(value) {
    setActivityTypeFilter(value)
    setPage(1)
  }

  function handleStatusChange(value) {
    setStatusFilter(value)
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
    setSeverityFilter('all')
    setActivityTypeFilter('all')
    setStatusFilter('all')
    setPage(1)
  }

  async function handleConfirmAction(note) {
    if (!pendingAction) return
    const { type, anomaly } = pendingAction
    setActionBusy(true)

    try {
      let updated
      let summaryText

      if (type === 'investigate') {
        updated = await markAnomalyInvestigating(anomaly.id, note)
        summaryText = `Marked ${updated.id} as Investigating (mock state).`
      } else if (type === 'review') {
        updated = await markAnomalyReviewed(anomaly.id, note)
        summaryText = `Marked ${updated.id} as Reviewed (mock state).`
      } else {
        updated = await resolveAnomaly(anomaly.id, note)
        summaryText = `Resolved anomaly ${updated.id} in local UEBA queue (mock state).`
      }

      setAnomalies((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      setHasMockMutations(true)
      setFeedback({ tone: 'success', message: summaryText })
      setPendingAction(null)
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to update investigation status.',
      })
    } finally {
      setActionBusy(false)
    }
  }

  function handleResetMockState() {
    const restored = resetMockBehaviourData()
    setAnomalies(restored)
    setHasMockMutations(false)
    setFeedback({
      tone: 'success',
      message: 'Restored simulated UEBA anomalies to their initial mock snapshot.',
    })
  }

  const dialogConfig = getActionDialogConfig(pendingAction)

  if (loadError) {
    return (
      <Panel
        title="Behaviour analytics unavailable"
        description="The console could not load simulated UEBA baselines and anomaly telemetry."
      >
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/15 text-rose-300">
              <AlertTriangle className="size-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium text-ink">Failed to load UEBA analytics</p>
              <p className="mt-1 text-xs text-muted">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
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
          Simulated UEBA analytics &amp; baselines (no live ML detection)
        </p>

        <div className="flex items-center gap-2">
          {!env.useApi && hasMockMutations && (
            <button
              type="button"
              onClick={handleResetMockState}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset mock state
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={handleRefresh}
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

      <BehaviourSummaryCards
        anomalies={anomalies}
        monitoredUsersCount={monitoredUsersCount}
        loading={loading}
        activeSeverity={severityFilter}
        onSelectSeverity={handleSeverityChange}
      />

      <BehaviourAnalyticsSection
        anomalies={anomalies}
        loginTrends={loginTrends}
        hourlyActivity={hourlyActivity}
        activityDistribution={activityDistribution}
        activityCategories={activityCategories}
        anomalyTrends={anomalyTrends}
        loading={loading}
        activeActivityType={activityTypeFilter}
        onSelectActivityType={handleActivityTypeChange}
      />

      <BehaviourFiltersBar
        search={search}
        onSearchChange={handleSearchChange}
        severityFilter={severityFilter}
        onSeverityChange={handleSeverityChange}
        activityTypeFilter={activityTypeFilter}
        onActivityTypeChange={handleActivityTypeChange}
        statusFilter={statusFilter}
        onStatusChange={handleStatusChange}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortSelect={handleSortSelect}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        totalMatched={filteredAndSortedAnomalies.length}
        totalAnomalies={anomalies.length}
      />

      <AnomalyDetectionTable
        anomalies={paginatedAnomalies}
        totalFiltered={filteredAndSortedAnomalies.length}
        page={safePage}
        totalPages={totalPages}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={handlePageSizeChange}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortColumn={handleSortColumn}
        loading={loading}
        selectedAnomalyId={selectedAnomalyId}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        onViewDetails={(item) => setSelectedAnomalyId(item.id)}
        onInvestigate={(item) => setPendingAction({ type: 'investigate', anomaly: item })}
        onReview={(item) => setPendingAction({ type: 'review', anomaly: item })}
        onResolve={(item) => setPendingAction({ type: 'resolve', anomaly: item })}
      />

      <BehaviourDetailsDrawer
        anomaly={selectedAnomaly}
        userAnomalies={userAnomalies}
        disableEscape={Boolean(pendingAction)}
        onSelectAnomaly={(id) => setSelectedAnomalyId(id)}
        onClose={() => setSelectedAnomalyId(null)}
        onInvestigate={(item) => setPendingAction({ type: 'investigate', anomaly: item })}
        onReview={(item) => setPendingAction({ type: 'review', anomaly: item })}
        onResolve={(item) => setPendingAction({ type: 'resolve', anomaly: item })}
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
        reasonLabel="Analyst note (optional)"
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
