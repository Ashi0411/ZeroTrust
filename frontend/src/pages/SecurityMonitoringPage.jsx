import { ArrowUpRight, CheckCircle2, Eye, RefreshCw, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import MonitoringSubNav from '../components/monitoring/MonitoringSubNav'
import MonitoringTrendsSection from '../components/monitoring/MonitoringTrendsSection'
import SecurityEventDetailsDrawer from '../components/monitoring/SecurityEventDetailsDrawer'
import SeveritySummaryCards from '../components/monitoring/SeveritySummaryCards'
import Panel from '../components/ui/Panel'
import { ErrorState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import {
  formatEventTypeLabel,
  formatMonitoringTimestamp,
} from '../config/monitoringConfig'
import { useToast } from '../hooks/useToast'
import {
  acknowledgeSecurityAlert,
  getAlertStatusCounts,
  getEventSeverityCounts,
  getMonitoringTrends,
  getSecurityEventById,
  listSecurityAlerts,
  listSecurityEvents,
  resolveSecurityAlert,
} from '../services/securityService'
import { cx } from '../utils/cx'

export default function SecurityMonitoringPage() {
  const navigate = useNavigate()
  const { notify } = useToast()

  const [severityCounts, setSeverityCounts] = useState(null)
  const [alertCounts, setAlertCounts] = useState(null)
  const [trends, setTrends] = useState(null)
  const [recentEvents, setRecentEvents] = useState([])
  const [openAlerts, setOpenAlerts] = useState([])

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)

  const [selectedEvent, setSelectedEvent] = useState(null)
  const [loadingEventDetail, setLoadingEventDetail] = useState(false)
  const [busyAlertId, setBusyAlertId] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([
      getEventSeverityCounts(),
      getAlertStatusCounts(),
      getMonitoringTrends().catch(() => null),
      listSecurityEvents({ page: 1, pageSize: 6 }),
      listSecurityAlerts({ status: 'OPEN', page: 1, pageSize: 6 }),
    ])
      .then(([sevData, alrCounts, trendData, eventsData, alertsData]) => {
        if (!active) return
        setSeverityCounts(sevData)
        setAlertCounts(alrCounts)
        setTrends(trendData)
        setRecentEvents(eventsData.items ?? [])
        setOpenAlerts(alertsData.items ?? [])
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load security monitoring telemetry from /api/security. Ensure FastAPI is running and you are authenticated.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  async function handleInspectEvent(item) {
    setSelectedEvent(item)
    setLoadingEventDetail(true)
    try {
      const fresh = await getSecurityEventById(item.id)
      setSelectedEvent(fresh)
    } catch {
      // Retain list payload if detail refetch fails.
    } finally {
      setLoadingEventDetail(false)
    }
  }

  async function handleQuickAlertAction(alert, action) {
    setBusyAlertId(alert.id)
    try {
      if (action === 'acknowledge') {
        await acknowledgeSecurityAlert(alert.id)
        notify({
          tone: 'success',
          title: 'Alert acknowledged',
          message: `"${alert.title}" moved to ACKNOWLEDGED.`,
        })
      } else {
        await resolveSecurityAlert(alert.id)
        notify({
          tone: 'success',
          title: 'Alert resolved',
          message: `"${alert.title}" marked RESOLVED and recorded in audit_logs.`,
        })
      }
      triggerReload()
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Alert update failed',
        message: err instanceof Error ? err.message : 'Unable to update alert status.',
      })
    } finally {
      setBusyAlertId(null)
    }
  }

  if (loadError && !severityCounts) {
    return (
      <div className="flex flex-col gap-4">
        <MonitoringSubNav />
        <ErrorState
          title="Security monitoring unavailable"
          message={loadError}
          onRetry={triggerReload}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MonitoringSubNav />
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

      <p className="text-xs text-faint">
        <span className="mr-2 rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
          Live API
        </span>
        Authoritative FastAPI Security Monitoring (`/api/security`) ·{' '}
        <span className="font-mono text-muted">
          {alertCounts?.OPEN ?? 0} open · {alertCounts?.ACKNOWLEDGED ?? 0} acknowledged ·{' '}
          {alertCounts?.RESOLVED ?? 0} resolved alerts
        </span>
      </p>

      <SeveritySummaryCards
        counts={severityCounts}
        loading={loading}
        onSelectSeverity={(sev) => {
          if (sev === 'all') {
            navigate('/monitoring/events')
          } else {
            navigate(`/monitoring/events?severity=${encodeURIComponent(sev)}`)
          }
        }}
      />

      <MonitoringTrendsSection stats={trends} loading={loading} />

      <div className="grid gap-4 xl:grid-cols-2">
        {/* Recent Security Events */}
        <Panel
          title="Recent Security Events"
          description="Latest PDP access decisions (ALLOW / STEP_UP_MFA / DENY) and policy telemetry."
          action={
            <Link
              to="/monitoring/events"
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              All events
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {recentEvents.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-xs text-faint">
              No security events recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-line/70">
              {recentEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge value={ev.severity} dot />
                      {ev.decision && <StatusBadge value={ev.decision} dot />}
                      <span className="font-mono text-[11px] text-faint">
                        {formatEventTypeLabel(ev.event_type)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-ink">{ev.summary}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-faint">
                      {ev.user?.email ?? 'System'} · {formatMonitoringTimestamp(ev.created_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleInspectEvent(ev)}
                    aria-label={`Inspect event ${ev.id.slice(0, 8)}`}
                    className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line bg-navy-950 text-muted hover:border-line-strong hover:text-cyan-300"
                  >
                    <Eye className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Active Open Alerts */}
        <Panel
          title="Open Security Alerts"
          description="Unified OPEN alerts across RISK, UBA, PDP, and AUTH awaiting SOC triage."
          action={
            <Link
              to="/monitoring/alerts"
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              Manage alerts
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {openAlerts.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line px-4 py-6 text-center text-xs text-faint">
              <ShieldCheck className="size-5 text-emerald-300" aria-hidden="true" />
              All unified security alerts have been triaged.
            </div>
          ) : (
            <ul className="divide-y divide-line/70">
              {openAlerts.map((alert) => {
                const isBusy = busyAlertId === alert.id
                return (
                  <li key={alert.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge value={alert.source} />
                          <StatusBadge value={alert.severity} dot />
                          <StatusBadge value={alert.status} dot />
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-ink">{alert.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">
                          {alert.description}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleQuickAlertAction(alert, 'acknowledge')}
                          className="cursor-pointer rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-400/20 disabled:opacity-50"
                        >
                          Acknowledge
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleQuickAlertAction(alert, 'resolve')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-400/20 disabled:opacity-50"
                        >
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                          Resolve
                        </button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>

      <SecurityEventDetailsDrawer
        event={selectedEvent}
        loading={loadingEventDetail}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  )
}
