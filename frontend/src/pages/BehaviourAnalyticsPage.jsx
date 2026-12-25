import { RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import AnomalyDetectionTable from '../components/behaviour/AnomalyDetectionTable'
import BehaviourAnalyticsSection from '../components/behaviour/BehaviourAnalyticsSection'
import BehaviourDetailsDrawer from '../components/behaviour/BehaviourDetailsDrawer'
import BehaviourFiltersBar from '../components/behaviour/BehaviourFiltersBar'
import BehaviourSummaryCards from '../components/behaviour/BehaviourSummaryCards'
import LoginHistoryTable from '../components/behaviour/LoginHistoryTable'
import UserActivityTable from '../components/behaviour/UserActivityTable'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import SegmentedControl from '../components/ui/SegmentedControl'
import { ErrorState } from '../components/ui/StateFeedback'
import { formatAnomalyType } from '../config/analyticsConfig'
import { useToast } from '../hooks/useToast'
import {
  getAnalyticsTrends,
  getUserBehaviourProfile,
  listActivities,
  listAnomalies,
  listLoginHistory,
  resolveAnomaly,
} from '../services/behaviourService'
import { cx } from '../utils/cx'

const tabOptions = [
  { id: 'anomalies', label: 'Anomaly Detection' },
  { id: 'activities', label: 'User Activities' },
  { id: 'logins', label: 'Login History' },
]

export default function BehaviourAnalyticsPage() {
  const { notify } = useToast()

  const [activeTab, setActiveTab] = useState('anomalies')
  const [trendWindow, setTrendWindow] = useState('7d')
  const [refreshTick, setRefreshTick] = useState(0)

  // Trends state
  const [trends, setTrends] = useState(null)
  const [trendsLoading, setTrendsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  // Anomalies state
  const [anomalies, setAnomalies] = useState([])
  const [anomaliesTotal, setAnomaliesTotal] = useState(0)
  const [anomaliesTotalPages, setAnomaliesTotalPages] = useState(0)
  const [anomaliesLoading, setAnomaliesLoading] = useState(true)
  const [anomalySearch, setAnomalySearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [anomalyTypeFilter, setAnomalyTypeFilter] = useState('all')
  const [resolvedFilter, setResolvedFilter] = useState('all')
  const [anomalyPage, setAnomalyPage] = useState(1)
  const [anomalyPageSize, setAnomalyPageSize] = useState(10)

  // User Activities state
  const [activities, setActivities] = useState([])
  const [activitiesTotal, setActivitiesTotal] = useState(0)
  const [activitiesTotalPages, setActivitiesTotalPages] = useState(0)
  const [activitiesLoading, setActivitiesLoading] = useState(true)
  const [activitySearch, setActivitySearch] = useState('')
  const [activityOutcome, setActivityOutcome] = useState('all')
  const [activityAction, setActivityAction] = useState('')
  const [activityPage, setActivityPage] = useState(1)
  const [activityPageSize, setActivityPageSize] = useState(10)

  // Login History state
  const [logins, setLogins] = useState([])
  const [loginsTotal, setLoginsTotal] = useState(0)
  const [loginsTotalPages, setLoginsTotalPages] = useState(0)
  const [loginsLoading, setLoginsLoading] = useState(true)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginResult, setLoginResult] = useState('all')
  const [loginIp, setLoginIp] = useState('')
  const [loginPage, setLoginPage] = useState(1)
  const [loginPageSize, setLoginPageSize] = useState(10)

  // Drawer & Resolve confirmation state
  const [selectedAnomaly, setSelectedAnomaly] = useState(null)
  const [drawerProfile, setDrawerProfile] = useState(null)
  const [loadingDrawerProfile, setLoadingDrawerProfile] = useState(false)
  const [pendingResolve, setPendingResolve] = useState(null)
  const [resolving, setResolving] = useState(false)

  // Fetch trends (/api/analytics/trends)
  useEffect(() => {
    let active = true
    getAnalyticsTrends({ window: trendWindow })
      .then((data) => {
        if (!active) return
        setTrends(data)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load UBA trends from /api/analytics/trends. Ensure FastAPI is running and you are authenticated.',
        )
      })
      .finally(() => {
        if (active) setTrendsLoading(false)
      })

    return () => {
      active = false
    }
  }, [trendWindow, refreshTick])

  // Fetch anomalies (/api/analytics/anomalies)
  useEffect(() => {
    let active = true
    const resolvedParam =
      resolvedFilter === 'open' ? false : resolvedFilter === 'resolved' ? true : null

    listAnomalies({
      search: anomalySearch,
      severity: severityFilter,
      anomalyType: anomalyTypeFilter,
      resolved: resolvedParam,
      page: anomalyPage,
      pageSize: anomalyPageSize,
    })
      .then((data) => {
        if (!active) return
        setAnomalies(data.items ?? [])
        setAnomaliesTotal(data.total ?? 0)
        setAnomaliesTotalPages(data.total_pages ?? 0)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load anomalies from /api/analytics/anomalies.',
        )
      })
      .finally(() => {
        if (active) setAnomaliesLoading(false)
      })

    return () => {
      active = false
    }
  }, [
    anomalySearch,
    severityFilter,
    anomalyTypeFilter,
    resolvedFilter,
    anomalyPage,
    anomalyPageSize,
    refreshTick,
  ])

  // Fetch activities (/api/analytics/activities)
  useEffect(() => {
    let active = true
    listActivities({
      search: activitySearch,
      action: activityAction,
      outcome: activityOutcome,
      page: activityPage,
      pageSize: activityPageSize,
    })
      .then((data) => {
        if (!active) return
        setActivities(data.items ?? [])
        setActivitiesTotal(data.total ?? 0)
        setActivitiesTotalPages(data.total_pages ?? 0)
      })
      .catch(() => {
        // Primary error banner is driven by trends/anomalies loadError.
      })
      .finally(() => {
        if (active) setActivitiesLoading(false)
      })

    return () => {
      active = false
    }
  }, [activitySearch, activityAction, activityOutcome, activityPage, activityPageSize, refreshTick])

  // Fetch login history (/api/analytics/login-history)
  useEffect(() => {
    let active = true
    const successParam =
      loginResult === 'success' ? true : loginResult === 'failed' ? false : null

    listLoginHistory({
      email: loginEmail,
      success: successParam,
      ipAddress: loginIp,
      page: loginPage,
      pageSize: loginPageSize,
    })
      .then((data) => {
        if (!active) return
        setLogins(data.items ?? [])
        setLoginsTotal(data.total ?? 0)
        setLoginsTotalPages(data.total_pages ?? 0)
      })
      .catch(() => {
        // Primary error banner is driven by trends/anomalies loadError.
      })
      .finally(() => {
        if (active) setLoginsLoading(false)
      })

    return () => {
      active = false
    }
  }, [loginEmail, loginResult, loginIp, loginPage, loginPageSize, refreshTick])

  const triggerReload = useCallback(() => {
    setTrendsLoading(true)
    setAnomaliesLoading(true)
    setActivitiesLoading(true)
    setLoginsLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  async function handleInspectAnomaly(item) {
    setSelectedAnomaly(item)
    setDrawerProfile(null)
    setLoadingDrawerProfile(true)
    try {
      const profile = await getUserBehaviourProfile(item.user_id)
      setDrawerProfile(profile)
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Unable to load user baseline',
        message: err instanceof Error ? err.message : 'Request failed.',
      })
    } finally {
      setLoadingDrawerProfile(false)
    }
  }

  async function handleConfirmResolve() {
    if (!pendingResolve) return
    setResolving(true)
    try {
      const updated = await resolveAnomaly(pendingResolve.id)
      setAnomalies((current) => current.map((item) => (item.id === updated.id ? updated : item)))
      if (selectedAnomaly?.id === updated.id) {
        setSelectedAnomaly(updated)
      }
      notify({
        tone: 'success',
        title: 'Anomaly resolved',
        message: `${formatAnomalyType(updated.anomaly_type)} marked resolved and audit-logged.`,
      })
      setPendingResolve(null)
      triggerReload()
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Unable to resolve anomaly',
        message: err instanceof Error ? err.message : 'Resolution request failed.',
      })
    } finally {
      setResolving(false)
    }
  }

  const hasAnomalyFilters =
    anomalySearch.trim() !== '' ||
    severityFilter !== 'all' ||
    anomalyTypeFilter !== 'all' ||
    resolvedFilter !== 'all'

  const hasActivityFilters =
    activitySearch.trim() !== '' ||
    activityAction.trim() !== '' ||
    activityOutcome !== 'all'

  const hasLoginFilters =
    loginEmail.trim() !== '' || loginResult !== 'all' || loginIp.trim() !== ''

  if (loadError && !trends && anomalies.length === 0) {
    return (
      <ErrorState
        title="Behaviour analytics unavailable"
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
          Authoritative FastAPI User Behaviour Analytics (`/api/analytics`) · Deterministic{' '}
          <span className="font-mono text-muted">
            {trends?.detection_methodology ?? 'rule_based_uba_v1'}
          </span>
        </p>

        <button
          type="button"
          disabled={trendsLoading || anomaliesLoading}
          onClick={triggerReload}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            className={cx('size-3.5', (trendsLoading || anomaliesLoading) && 'animate-spin')}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      <BehaviourSummaryCards
        trends={trends}
        loading={trendsLoading}
        activeSeverity={severityFilter}
        onSelectSeverity={(next) => {
          setActiveTab('anomalies')
          setSeverityFilter(next)
          setAnomalyPage(1)
        }}
        onShowActiveOnly={() => {
          setActiveTab('anomalies')
          setResolvedFilter((cur) => (cur === 'open' ? 'all' : 'open'))
          setAnomalyPage(1)
        }}
      />

      <BehaviourAnalyticsSection
        trends={trends}
        trendWindow={trendWindow}
        onTrendWindowChange={(next) => {
          setTrendsLoading(true)
          setTrendWindow(next)
        }}
        loading={trendsLoading}
        activeAnomalyType={anomalyTypeFilter}
        onSelectAnomalyType={(next) => {
          setActiveTab('anomalies')
          setAnomalyTypeFilter(next)
          setAnomalyPage(1)
        }}
      />

      {/* Operational Dataset Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <SegmentedControl
          label="UBA telemetry dataset"
          value={activeTab}
          options={tabOptions}
          onChange={setActiveTab}
        />
        <p className="font-mono text-[11px] text-faint">
          {anomaliesTotal} anomalies · {activitiesTotal} activities · {loginsTotal} login records
        </p>
      </div>

      {activeTab === 'anomalies' && (
        <>
          <BehaviourFiltersBar
            search={anomalySearch}
            onSearchChange={(val) => {
              setAnomalySearch(val)
              setAnomalyPage(1)
            }}
            severityFilter={severityFilter}
            onSeverityChange={(val) => {
              setSeverityFilter(val)
              setAnomalyPage(1)
            }}
            anomalyTypeFilter={anomalyTypeFilter}
            onAnomalyTypeChange={(val) => {
              setAnomalyTypeFilter(val)
              setAnomalyPage(1)
            }}
            resolvedFilter={resolvedFilter}
            onResolvedChange={(val) => {
              setResolvedFilter(val)
              setAnomalyPage(1)
            }}
            hasActiveFilters={hasAnomalyFilters}
            onResetFilters={() => {
              setAnomalySearch('')
              setSeverityFilter('all')
              setAnomalyTypeFilter('all')
              setResolvedFilter('all')
              setAnomalyPage(1)
            }}
            totalMatched={anomaliesTotal}
            totalAnomalies={trends?.total_anomalies ?? anomaliesTotal}
          />

          <AnomalyDetectionTable
            anomalies={anomalies}
            totalFiltered={anomaliesTotal}
            page={anomalyPage}
            totalPages={anomaliesTotalPages}
            pageSize={anomalyPageSize}
            onPageChange={setAnomalyPage}
            onPageSizeChange={(size) => {
              setAnomalyPageSize(size)
              setAnomalyPage(1)
            }}
            loading={anomaliesLoading}
            selectedAnomalyId={selectedAnomaly?.id ?? null}
            hasActiveFilters={hasAnomalyFilters}
            onResetFilters={() => {
              setAnomalySearch('')
              setSeverityFilter('all')
              setAnomalyTypeFilter('all')
              setResolvedFilter('all')
              setAnomalyPage(1)
            }}
            onViewDetails={handleInspectAnomaly}
            onResolve={(item) => setPendingResolve(item)}
          />
        </>
      )}

      {activeTab === 'activities' && (
        <UserActivityTable
          activities={activities}
          total={activitiesTotal}
          page={activityPage}
          totalPages={activitiesTotalPages}
          pageSize={activityPageSize}
          onPageChange={setActivityPage}
          onPageSizeChange={(size) => {
            setActivityPageSize(size)
            setActivityPage(1)
          }}
          search={activitySearch}
          onSearchChange={(val) => {
            setActivitySearch(val)
            setActivityPage(1)
          }}
          outcomeFilter={activityOutcome}
          onOutcomeChange={(val) => {
            setActivityOutcome(val)
            setActivityPage(1)
          }}
          actionFilter={activityAction}
          onActionFilterChange={(val) => {
            setActivityAction(val)
            setActivityPage(1)
          }}
          hasActiveFilters={hasActivityFilters}
          onResetFilters={() => {
            setActivitySearch('')
            setActivityAction('')
            setActivityOutcome('all')
            setActivityPage(1)
          }}
          loading={activitiesLoading}
        />
      )}

      {activeTab === 'logins' && (
        <LoginHistoryTable
          logins={logins}
          total={loginsTotal}
          page={loginPage}
          totalPages={loginsTotalPages}
          pageSize={loginPageSize}
          onPageChange={setLoginPage}
          onPageSizeChange={(size) => {
            setLoginPageSize(size)
            setLoginPage(1)
          }}
          emailSearch={loginEmail}
          onEmailSearchChange={(val) => {
            setLoginEmail(val)
            setLoginPage(1)
          }}
          resultFilter={loginResult}
          onResultFilterChange={(val) => {
            setLoginResult(val)
            setLoginPage(1)
          }}
          ipFilter={loginIp}
          onIpFilterChange={(val) => {
            setLoginIp(val)
            setLoginPage(1)
          }}
          hasActiveFilters={hasLoginFilters}
          onResetFilters={() => {
            setLoginEmail('')
            setLoginResult('all')
            setLoginIp('')
            setLoginPage(1)
          }}
          loading={loginsLoading}
        />
      )}

      <BehaviourDetailsDrawer
        anomaly={selectedAnomaly}
        userProfile={drawerProfile}
        loadingProfile={loadingDrawerProfile}
        disableEscape={Boolean(pendingResolve)}
        onSelectAnomaly={handleInspectAnomaly}
        onClose={() => {
          setSelectedAnomaly(null)
          setDrawerProfile(null)
        }}
        onResolve={(item) => setPendingResolve(item)}
      />

      <ConfirmDialog
        open={Boolean(pendingResolve)}
        title={
          pendingResolve
            ? `Resolve ${formatAnomalyType(pendingResolve.anomaly_type)}?`
            : 'Resolve anomaly'
        }
        description="Resolving marks this behavioural anomaly closed in PostgreSQL and appends an immutable entry to audit_logs."
        confirmLabel="Resolve anomaly"
        tone="emerald"
        details={
          pendingResolve
            ? [
                { label: 'Anomaly ID', value: pendingResolve.id },
                { label: 'User', value: pendingResolve.user?.email ?? pendingResolve.user_id },
                { label: 'Severity / Score', value: `${pendingResolve.severity} · ${pendingResolve.score}/100` },
              ]
            : []
        }
        busy={resolving}
        onConfirm={handleConfirmResolve}
        onCancel={() => {
          if (!resolving) setPendingResolve(null)
        }}
      />
    </div>
  )
}
