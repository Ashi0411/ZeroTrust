import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import RiskAnalyticsSection from '../components/risk/RiskAnalyticsSection'
import RiskAssessmentTable from '../components/risk/RiskAssessmentTable'
import RiskDetailsDrawer from '../components/risk/RiskDetailsDrawer'
import RiskFiltersBar from '../components/risk/RiskFiltersBar'
import RiskSummaryCards from '../components/risk/RiskSummaryCards'
import Panel from '../components/ui/Panel'
import { env } from '../config/env'
import { PROTOTYPE_RISK_FACTORS, riskSnapshotMeta } from '../data/riskAssessments'
import { listRiskAssessments } from '../services/riskService'
import { cx } from '../utils/cx'

const WINDOW_MS = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
}

export default function RiskAssessmentPage() {
  const [assessments, setAssessments] = useState([])
  const [trends, setTrends] = useState({})
  const [factorCatalog, setFactorCatalog] = useState(PROTOTYPE_RISK_FACTORS)
  const [snapshotMeta, setSnapshotMeta] = useState({
    generatedAt: '',
    referenceNowIso: riskSnapshotMeta.referenceNowIso,
    mfaReevaluationNote: riskSnapshotMeta.mfaReevaluationNote,
    source: env.useApi ? 'live' : 'mock',
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [search, setSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState('all')
  const [decisionFilter, setDecisionFilter] = useState('all')
  const [datePreset, setDatePreset] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [sortBy, setSortBy] = useState('timestamp')
  const [sortDirection, setSortDirection] = useState('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [selectedAssessmentId, setSelectedAssessmentId] = useState(null)

  const applyResponse = useCallback((response) => {
    setAssessments(response.assessments ?? [])
    setTrends(response.trends ?? {})
    setFactorCatalog(response.factorCatalog ?? PROTOTYPE_RISK_FACTORS)
    setSnapshotMeta({
      generatedAt: response.generatedAt ?? '',
      referenceNowIso: response.referenceNowIso ?? new Date().toISOString(),
      mfaReevaluationNote:
        response.mfaReevaluationNote ?? riskSnapshotMeta.mfaReevaluationNote,
      source: response.source ?? (env.useApi ? 'live' : 'mock'),
    })
    setLoadError(null)
  }, [])

  useEffect(() => {
    let active = true

    listRiskAssessments({ delayMs: 180 })
      .then((response) => {
        if (active) applyResponse(response)
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load risk assessments.',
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

  async function handleRefresh() {
    setLoading(true)
    setLoadError(null)
    try {
      const response = await listRiskAssessments({ delayMs: 220 })
      applyResponse(response)
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load risk assessments.',
      )
    } finally {
      setLoading(false)
    }
  }

  const filteredAndSortedAssessments = useMemo(() => {
    const query = search.trim().toLowerCase()
    const anchorMs = Date.parse(snapshotMeta.referenceNowIso)
    const customStartMs = startDate ? Date.parse(`${startDate}T00:00:00Z`) : null
    const customEndMs = endDate ? Date.parse(`${endDate}T23:59:59.999Z`) : null

    const filtered = assessments.filter((item) => {
      if (levelFilter !== 'all' && item.riskLevel !== levelFilter) {
        return false
      }
      if (decisionFilter !== 'all' && item.decision !== decisionFilter) {
        return false
      }

      const itemTimeMs = Date.parse(item.timestamp)
      if (datePreset in WINDOW_MS) {
        if (anchorMs - itemTimeMs > WINDOW_MS[datePreset]) {
          return false
        }
      } else if (datePreset === 'custom') {
        if (customStartMs && itemTimeMs < customStartMs) return false
        if (customEndMs && itemTimeMs > customEndMs) return false
      }

      if (!query) return true

      return (
        item.id.toLowerCase().includes(query) ||
        item.user.username.toLowerCase().includes(query) ||
        item.user.fullName.toLowerCase().includes(query) ||
        item.device.name.toLowerCase().includes(query) ||
        item.device.id.toLowerCase().includes(query) ||
        item.resource.name.toLowerCase().includes(query)
      )
    })

    return [...filtered].sort((a, b) => {
      let comparison = 0
      if (sortBy === 'riskScore') {
        comparison = a.riskScore - b.riskScore
      } else {
        comparison = Date.parse(a.timestamp) - Date.parse(b.timestamp)
      }
      return sortDirection === 'asc' ? comparison : -comparison
    })
  }, [
    assessments,
    search,
    levelFilter,
    decisionFilter,
    datePreset,
    startDate,
    endDate,
    sortBy,
    sortDirection,
    snapshotMeta.referenceNowIso,
  ])

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedAssessments.length / pageSize))
  const safePage = Math.min(page, totalPages)

  const paginatedAssessments = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredAndSortedAssessments.slice(start, start + pageSize)
  }, [filteredAndSortedAssessments, safePage, pageSize])

  const selectedAssessment = useMemo(
    () => assessments.find((item) => item.id === selectedAssessmentId) ?? null,
    [assessments, selectedAssessmentId],
  )

  const hasActiveFilters =
    search.trim() !== '' ||
    levelFilter !== 'all' ||
    decisionFilter !== 'all' ||
    datePreset !== 'all' ||
    startDate !== '' ||
    endDate !== ''

  function handleSearchChange(value) {
    setSearch(value)
    setPage(1)
  }

  function handleLevelChange(value) {
    setLevelFilter(value)
    setPage(1)
  }

  function handleDecisionChange(value) {
    setDecisionFilter(value)
    setPage(1)
  }

  function handleDatePresetChange(value) {
    setDatePreset(value)
    if (value !== 'custom') {
      setStartDate('')
      setEndDate('')
    }
    setPage(1)
  }

  function handleStartDateChange(value) {
    setStartDate(value)
    setPage(1)
  }

  function handleEndDateChange(value) {
    setEndDate(value)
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
    setLevelFilter('all')
    setDecisionFilter('all')
    setDatePreset('all')
    setStartDate('')
    setEndDate('')
    setPage(1)
  }

  if (loadError) {
    return (
      <Panel
        title="Risk assessments unavailable"
        description="The console could not retrieve contextual risk evaluations from the risk service."
      >
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/15 text-rose-300">
              <AlertTriangle className="size-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium text-ink">Failed to fetch risk assessment records</p>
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
          Simulated risk assessments · Illustrative prototype weights (not production-calibrated)
        </p>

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

      <RiskSummaryCards
        assessments={assessments}
        loading={loading}
        activeLevel={levelFilter}
        onSelectLevel={handleLevelChange}
      />

      <RiskAnalyticsSection
        assessments={assessments}
        trends={trends}
        factorCatalog={factorCatalog}
        loading={loading}
      />

      <RiskFiltersBar
        search={search}
        onSearchChange={handleSearchChange}
        levelFilter={levelFilter}
        onLevelChange={handleLevelChange}
        decisionFilter={decisionFilter}
        onDecisionChange={handleDecisionChange}
        datePreset={datePreset}
        onDatePresetChange={handleDatePresetChange}
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={handleStartDateChange}
        onEndDateChange={handleEndDateChange}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortSelect={handleSortSelect}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        totalMatched={filteredAndSortedAssessments.length}
        totalAssessments={assessments.length}
      />

      <RiskAssessmentTable
        assessments={paginatedAssessments}
        totalFiltered={filteredAndSortedAssessments.length}
        page={safePage}
        totalPages={totalPages}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={handlePageSizeChange}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortColumn={handleSortColumn}
        loading={loading}
        selectedAssessmentId={selectedAssessmentId}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        onViewDetails={(item) => setSelectedAssessmentId(item.id)}
      />

      <RiskDetailsDrawer
        assessment={selectedAssessment}
        factorCatalog={factorCatalog}
        mfaReevaluationNote={snapshotMeta.mfaReevaluationNote}
        onClose={() => setSelectedAssessmentId(null)}
      />
    </div>
  )
}
