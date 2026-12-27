import { Play, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import RiskAlertsPanel from '../components/risk/RiskAlertsPanel'
import RiskAnalyticsSection from '../components/risk/RiskAnalyticsSection'
import RiskAssessmentTable from '../components/risk/RiskAssessmentTable'
import RiskDetailsDrawer from '../components/risk/RiskDetailsDrawer'
import RiskFiltersBar from '../components/risk/RiskFiltersBar'
import RiskSummaryCards from '../components/risk/RiskSummaryCards'
import { ErrorState } from '../components/ui/StateFeedback'
import { useToast } from '../hooks/useToast'
import {
  acknowledgeRiskAlert,
  evaluateRisk,
  getRiskAssessmentById,
  getRiskStats,
  listRiskAlerts,
  listRiskAssessments,
} from '../services/riskService'
import { cx } from '../utils/cx'
import { getOrCreateDeviceId } from '../utils/deviceId'

function resolveDateRange(preset, startDate, endDate) {
  if (preset === 'all') return { fromDate: '', toDate: '' }
  const now = new Date()
  if (preset === '24h') {
    return { fromDate: new Date(now.getTime() - 24 * 3600 * 1000).toISOString(), toDate: '' }
  }
  if (preset === '7d') {
    return { fromDate: new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString(), toDate: '' }
  }
  if (preset === '30d') {
    return { fromDate: new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString(), toDate: '' }
  }
  return {
    fromDate: startDate ? `${startDate}T00:00:00Z` : '',
    toDate: endDate ? `${endDate}T23:59:59Z` : '',
  }
}

export default function RiskAssessmentPage() {
  const { notify } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const [stats, setStats] = useState(null)
  const [assessments, setAssessments] = useState([])
  const [totalFiltered, setTotalFiltered] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [alerts, setAlerts] = useState([])
  const [alertStatusFilter, setAlertStatusFilter] = useState('all')

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [evaluating, setEvaluating] = useState(false)
  const [acknowledgingId, setAcknowledgingId] = useState(null)
  const [selectedAssessment, setSelectedAssessment] = useState(null)

  const [search, setSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState('all')
  const [decisionFilter, setDecisionFilter] = useState('all')
  const [datePreset, setDatePreset] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [sortBy, setSortBy] = useState('created_at')
  const [sortDirection, setSortDirection] = useState('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [refreshTick, setRefreshTick] = useState(0)

  // Deep-link support: /risk?id=<assessment_uuid>
  const deepLinkId = searchParams.get('id')
  useEffect(() => {
    if (!deepLinkId) return undefined
    let active = true
    getRiskAssessmentById(deepLinkId)
      .then((detail) => {
        if (active) setSelectedAssessment(detail)
      })
      .catch(() => {
        // Ignore unknown deep-link IDs gracefully.
      })
    return () => {
      active = false
    }
  }, [deepLinkId])

  useEffect(() => {
    let active = true
    const { fromDate, toDate } = resolveDateRange(datePreset, startDate, endDate)

    Promise.all([
      getRiskStats(),
      listRiskAssessments({
        search,
        riskLevel: levelFilter,
        recommendedAction: decisionFilter,
        fromDate,
        toDate,
        sortBy,
        sortOrder: sortDirection,
        page,
        pageSize,
      }),
      listRiskAlerts({ status: alertStatusFilter, page: 1, pageSize: 10 }),
    ])
      .then(([statsData, listData, alertsData]) => {
        if (!active) return
        setStats(statsData)
        setAssessments(listData.items ?? [])
        setTotalFiltered(listData.total ?? 0)
        setTotalPages(listData.total_pages ?? 0)
        setAlerts(alertsData.items ?? [])
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load risk analytics from /api/risk. Ensure FastAPI is running and you are authenticated.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [
    search,
    levelFilter,
    decisionFilter,
    datePreset,
    startDate,
    endDate,
    sortBy,
    sortDirection,
    page,
    pageSize,
    alertStatusFilter,
    refreshTick,
  ])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  async function handleRunLiveEvaluation() {
    setEvaluating(true)
    try {
      const evaluated = await evaluateRisk({
        clientDeviceUuid: getOrCreateDeviceId(),
        resourceCode: 'finance-portal',
      })
      setSelectedAssessment(evaluated)
      notify({
        tone: evaluated.risk_level === 'LOW' ? 'success' : 'warning',
        title: `Risk evaluated: ${evaluated.score}/100 (${evaluated.risk_level})`,
        message: `Backend recommended ${evaluated.recommended_action}.${evaluated.alert_created ? ' Unified RISK alert emitted.' : ''}`,
      })
      triggerReload()
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Risk evaluation failed',
        message: err instanceof Error ? err.message : 'Unable to run backend risk evaluation.',
      })
    } finally {
      setEvaluating(false)
    }
  }

  async function handleInspectAssessment(itemOrId) {
    const id = typeof itemOrId === 'string' ? itemOrId : itemOrId.id
    if (typeof itemOrId === 'object') {
      setSelectedAssessment(itemOrId)
    }
    try {
      const fresh = await getRiskAssessmentById(id)
      setSelectedAssessment(fresh)
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Unable to load assessment details',
        message: err instanceof Error ? err.message : 'Request failed.',
      })
    }
  }

  async function handleAcknowledgeAlert(alertId) {
    setAcknowledgingId(alertId)
    try {
      const updated = await acknowledgeRiskAlert(alertId)
      setAlerts((current) => current.map((a) => (a.id === updated.id ? updated : a)))
      notify({
        tone: 'success',
        title: 'Risk alert acknowledged',
        message: 'Alert status updated to ACKNOWLEDGED in unified security_alerts.',
      })
      triggerReload()
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Acknowledgement failed',
        message: err instanceof Error ? err.message : 'Unable to acknowledge risk alert.',
      })
    } finally {
      setAcknowledgingId(null)
    }
  }

  const hasActiveFilters =
    search.trim() !== '' ||
    levelFilter !== 'all' ||
    decisionFilter !== 'all' ||
    datePreset !== 'all' ||
    startDate !== '' ||
    endDate !== ''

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
    setLevelFilter('all')
    setDecisionFilter('all')
    setDatePreset('all')
    setStartDate('')
    setEndDate('')
    setPage(1)
  }

  if (loadError) {
    return (
      <ErrorState
        title="Risk assessments unavailable"
        message={loadError}
        onRetry={triggerReload}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-faint">
          <span className="mr-2 rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Live API
          </span>
          Authoritative FastAPI Risk Assessment Engine (`/api/risk`) · Rule-based 0–100 scoring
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
            disabled={evaluating}
            onClick={handleRunLiveEvaluation}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-semibold text-navy-950 hover:bg-cyan-300 disabled:opacity-60"
          >
            <Play className="size-3.5" aria-hidden="true" />
            {evaluating ? 'Evaluating…' : 'Evaluate current session'}
          </button>
        </div>
      </div>

      <RiskSummaryCards
        stats={stats}
        loading={loading}
        activeLevel={levelFilter}
        onSelectLevel={(next) => {
          setLevelFilter(next)
          setPage(1)
        }}
      />

      <RiskAnalyticsSection stats={stats} loading={loading} />

      <RiskAlertsPanel
        alerts={alerts}
        statusFilter={alertStatusFilter}
        onStatusChange={setAlertStatusFilter}
        acknowledgingId={acknowledgingId}
        onAcknowledge={handleAcknowledgeAlert}
        onSelectAssessment={handleInspectAssessment}
      />

      <RiskFiltersBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val)
          setPage(1)
        }}
        levelFilter={levelFilter}
        onLevelChange={(val) => {
          setLevelFilter(val)
          setPage(1)
        }}
        decisionFilter={decisionFilter}
        onDecisionChange={(val) => {
          setDecisionFilter(val)
          setPage(1)
        }}
        datePreset={datePreset}
        onDatePresetChange={(val) => {
          setDatePreset(val)
          if (val !== 'custom') {
            setStartDate('')
            setEndDate('')
          }
          setPage(1)
        }}
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={(val) => {
          setStartDate(val)
          setPage(1)
        }}
        onEndDateChange={(val) => {
          setEndDate(val)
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
        totalAssessments={stats?.total_assessments ?? totalFiltered}
      />

      <RiskAssessmentTable
        assessments={assessments}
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
        selectedAssessmentId={selectedAssessment?.id ?? null}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        onViewDetails={handleInspectAssessment}
      />

      <RiskDetailsDrawer
        assessment={selectedAssessment}
        onClose={() => {
          setSelectedAssessment(null)
          if (deepLinkId) {
            setSearchParams({})
          }
        }}
      />
    </div>
  )
}
