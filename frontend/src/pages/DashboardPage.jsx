import { RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AccessDecisionChart from '../components/dashboard/AccessDecisionChart'
import DeviceTrustOverview from '../components/dashboard/DeviceTrustOverview'
import EmployeeDashboardView from '../components/dashboard/EmployeeDashboardView'
import QuickModuleNav from '../components/dashboard/QuickModuleNav'
import RecentActivitiesFeed from '../components/dashboard/RecentActivitiesFeed'
import RecentEventsTable from '../components/dashboard/RecentEventsTable'
import RiskDistributionChart from '../components/dashboard/RiskDistributionChart'
import SecurityActivityChart from '../components/dashboard/SecurityActivityChart'
import { ErrorState, LoadingState } from '../components/ui/StateFeedback'
import StatCard from '../components/ui/StatCard'
import { formatMonitoringTimestamp } from '../config/monitoringConfig'
import { useAuth } from '../hooks/useAuth'
import {
  loadCommandCenterDashboard,
  loadEmployeeDashboard,
} from '../services/dashboardService'
import { cx } from '../utils/cx'

export default function DashboardPage() {
  const { user, hasAnyRole } = useAuth()
  const navigate = useNavigate()

  const isCommandCenterRole = hasAnyRole('Admin', 'Security Analyst', 'Manager')
  const isSocRole = hasAnyRole('Admin', 'Security Analyst')

  const [commandData, setCommandData] = useState(null)
  const [employeeData, setEmployeeData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    let active = true
    const loader = isCommandCenterRole
      ? loadCommandCenterDashboard({ includeSocFeeds: isSocRole }).then((data) => {
          if (active) {
            setCommandData(data)
            setError(null)
          }
        })
      : loadEmployeeDashboard().then((data) => {
          if (active) {
            setEmployeeData(data)
            setError(null)
          }
        })

    loader
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load live dashboard metrics from /api/dashboard/stats. Ensure FastAPI is running and you are authenticated.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [isCommandCenterRole, isSocRole, refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  if (!isCommandCenterRole) {
    if (loading && !employeeData) {
      return <LoadingState label="Loading your Zero Trust security overview…" />
    }
    return (
      <EmployeeDashboardView
        user={user}
        data={employeeData}
        loading={loading}
        onRefresh={triggerReload}
      />
    )
  }

  if (loading && !commandData) {
    return <LoadingState label="Aggregating live Zero Trust telemetry from /api/dashboard/stats…" />
  }

  if (error && !commandData) {
    return (
      <ErrorState
        title="Security Command Center unavailable"
        message={error}
        onRetry={triggerReload}
      />
    )
  }

  if (!commandData) return null

  const { summary } = commandData

  const kpiCards = [
    {
      id: 'users',
      label: 'Total / Active Users',
      value: `${summary.total_users.toLocaleString('en-US')}`,
      detail: `${summary.active_users.toLocaleString('en-US')} active · ${summary.active_sessions} live sessions`,
      icon: 'users',
      tone: 'cyan',
      to: '/users',
    },
    {
      id: 'devices',
      label: 'Registered Devices',
      value: `${summary.registered_devices.toLocaleString('en-US')}`,
      detail: `${summary.trusted_devices} trusted (${summary.trusted_device_percent}%) · ${summary.untrusted_devices} untrusted/revoked`,
      icon: 'trusted',
      tone: summary.untrusted_devices > 0 ? 'amber' : 'emerald',
      to: '/devices',
    },
    {
      id: 'blocked',
      label: 'Blocked Access Requests',
      value: `${summary.blocked_access_requests.toLocaleString('en-US')}`,
      detail: `${commandData.decisions.STEP_UP_MFA} step-up · ${commandData.decisions.ALLOW} allowed`,
      icon: 'risk',
      tone: summary.blocked_access_requests > 0 ? 'rose' : 'emerald',
      to: '/monitoring/events',
    },
    {
      id: 'high-risk',
      label: 'High-Risk Activities',
      value: `${summary.high_risk_events.toLocaleString('en-US')}`,
      detail: `${summary.active_anomalies} active UBA anomalies · Avg risk ${summary.average_risk_score}`,
      icon: 'warning',
      tone: summary.high_risk_events > 0 ? 'amber' : 'emerald',
      to: '/risk',
    },
    {
      id: 'alerts',
      label: 'Active Security Alerts',
      value: `${summary.open_alerts.toLocaleString('en-US')}`,
      detail: `${summary.critical_alerts} critical requiring immediate triage`,
      icon: 'risk',
      tone: summary.open_alerts > 0 ? 'rose' : 'emerald',
      to: '/monitoring/alerts',
    },
    {
      id: 'events',
      label: 'Security Events',
      value: `${summary.total_security_events.toLocaleString('en-US')}`,
      detail: 'Authoritative events in PostgreSQL security_events',
      icon: 'activity',
      tone: 'cyan',
      to: '/monitoring/events',
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-faint">
          <span className="mr-2 rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Live Command Center
          </span>
          Aggregated from <code className="font-mono text-muted">/api/dashboard/stats</code> ·
          Updated {formatMonitoringTimestamp(commandData.generatedAt)}
        </p>

        <button
          type="button"
          disabled={loading}
          onClick={triggerReload}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:opacity-50"
        >
          <RefreshCw className={cx('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* 6 Overview KPI Cards */}
      <section aria-label="Security command center KPIs" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpiCards.map((card) => (
          <StatCard
            key={card.id}
            metric={card}
            onClick={() => navigate(card.to)}
          />
        ))}
      </section>

      {/* Row 1 Recharts: Security Event Trends + Risk-Level Distribution */}
      <section aria-label="Security event trends and risk distribution" className="grid gap-4 xl:grid-cols-3">
        <SecurityActivityChart className="xl:col-span-2" activity={commandData.activity} />
        <RiskDistributionChart
          distribution={commandData.riskDistribution}
          averageRisk={summary.average_risk_score}
          description="Live risk assessments grouped across LOW, MEDIUM, HIGH, and CRITICAL."
        />
      </section>

      {/* Row 2 Recharts: Device Trust Distribution + Access Decision Breakdown */}
      <section aria-label="Device trust and access decisions" className="grid gap-4 xl:grid-cols-2">
        <DeviceTrustOverview
          summary={commandData.deviceTrust}
          devices={commandData.watchedDevices}
        />
        <AccessDecisionChart decisions={commandData.decisions} />
      </section>

      {/* Row 3 Feeds: Recent Access Decisions & Security Events + Recent User Activities */}
      <section aria-label="Recent decisions and activities" className="grid items-start gap-4 xl:grid-cols-5">
        <RecentEventsTable className="xl:col-span-3" events={commandData.recentEvents} />
        <RecentActivitiesFeed className="xl:col-span-2" activities={commandData.recentActivities} />
      </section>

      {/* Quick Navigation to All Accessible Modules */}
      <QuickModuleNav />
    </div>
  )
}
