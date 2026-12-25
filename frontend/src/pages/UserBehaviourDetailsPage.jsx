import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  UserRound,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AnomalyScoreBar from '../components/ui/AnomalyScoreBar'
import Panel from '../components/ui/Panel'
import { ErrorState, LoadingState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import {
  formatAnomalyType,
  formatUtcTimestamp,
} from '../config/analyticsConfig'
import { useToast } from '../hooks/useToast'
import {
  getUserBehaviourProfile,
  resolveAnomaly,
} from '../services/behaviourService'
import { cx } from '../utils/cx'

export default function UserBehaviourDetailsPage() {
  const { userId } = useParams()
  const { notify } = useToast()

  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [resolvingId, setResolvingId] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    if (!userId) return undefined
    let active = true
    getUserBehaviourProfile(userId)
      .then((data) => {
        if (!active) return
        setProfile(data)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load user behaviour profile from /api/analytics/users/{id}/profile.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [userId, refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  async function handleResolve(anomaly) {
    setResolvingId(anomaly.id)
    try {
      const updated = await resolveAnomaly(anomaly.id)
      setProfile((current) => {
        if (!current) return current
        return {
          ...current,
          active_anomalies_count: Math.max(0, (current.active_anomalies_count ?? 1) - 1),
          recent_anomalies: current.recent_anomalies.map((item) =>
            item.id === updated.id ? updated : item,
          ),
        }
      })
      notify({
        tone: 'success',
        title: 'Anomaly resolved',
        message: `${formatAnomalyType(updated.anomaly_type)} closed in PostgreSQL.`,
      })
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Resolution failed',
        message: err instanceof Error ? err.message : 'Unable to resolve anomaly.',
      })
    } finally {
      setResolvingId(null)
    }
  }

  if (loading && !profile) {
    return <LoadingState label="Loading user behavioural baseline and telemetry…" />
  }

  if (error && !profile) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/behaviour"
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Behaviour Analytics
        </Link>
        <ErrorState title="User behaviour profile unavailable" message={error} onRetry={triggerReload} />
      </div>
    )
  }

  if (!profile) return null

  const { user, baseline, active_anomalies_count: activeCount } = profile

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/behaviour"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Behaviour Analytics
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to={`/users/${user.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink"
          >
            <UserRound className="size-3.5" aria-hidden="true" />
            Open User Account
          </Link>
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
      </div>

      {/* Identity & Computed Baseline */}
      <Panel
        title={user.full_name}
        description={`${user.email}${user.department ? ` · ${user.department}` : ''}`}
        action={
          <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            {profile.detection_methodology}
          </span>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-line bg-navy-950/60 p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-faint">Typical Login Hours (UTC)</p>
            <p className="mt-1.5 font-mono text-sm font-medium text-ink">
              {baseline.typical_hours_utc}
            </p>
          </div>
          <div className="rounded-lg border border-line bg-navy-950/60 p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-faint">Active Anomalies</p>
            <p className={cx('mt-1.5 font-mono text-lg font-semibold', activeCount > 0 ? 'text-rose-300' : 'text-emerald-300')}>
              {activeCount}
            </p>
          </div>
          <div className="rounded-lg border border-line bg-navy-950/60 p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-faint">Logins (Total / Failed)</p>
            <p className="mt-1.5 font-mono text-lg font-semibold text-ink">
              {baseline.total_logins}{' '}
              <span className="text-xs font-normal text-rose-300">/ {baseline.failed_logins} failed</span>
            </p>
          </div>
          <div className="rounded-lg border border-line bg-navy-950/60 p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-faint">Devices / Activities</p>
            <p className="mt-1.5 font-mono text-lg font-semibold text-ink">
              {baseline.known_device_count}{' '}
              <span className="text-xs font-normal text-muted">/ {baseline.total_activities} events</span>
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-faint">
          <span>Known IP subnets:</span>
          {baseline.known_subnets.length === 0 ? (
            <span className="font-mono text-muted">No successful login subnets established yet</span>
          ) : (
            baseline.known_subnets.map((subnet) => (
              <span
                key={subnet}
                className="rounded border border-line bg-navy-950 px-2 py-0.5 font-mono text-[11px] text-ink"
              >
                {subnet}
              </span>
            ))
          )}
        </div>
      </Panel>

      {/* Recent Anomalies */}
      <Panel
        title="Detected Behaviour Anomalies"
        description="Deterministic anomalies raised for this user."
        action={
          <span className="font-mono text-xs text-muted">
            {profile.recent_anomalies.length} recent
          </span>
        }
      >
        {profile.recent_anomalies.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-line px-4 py-6 text-xs text-faint">
            <AlertTriangle className="size-4 text-emerald-300" aria-hidden="true" />
            No behavioural anomalies detected for this user.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {profile.recent_anomalies.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-line bg-navy-950/50 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-ink">
                      {formatAnomalyType(item.anomaly_type)}
                    </span>
                    <StatusBadge value={item.severity} dot />
                    <StatusBadge value={item.resolved_at ? 'RESOLVED' : 'OPEN'} dot />
                  </div>
                  <p className="mt-1 text-xs text-muted">{item.description}</p>
                  <p className="mt-1 font-mono text-[11px] text-faint">
                    Detected {formatUtcTimestamp(item.detected_at)}
                    {item.resolved_at ? ` · Resolved ${formatUtcTimestamp(item.resolved_at)}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <AnomalyScoreBar score={item.score} className="w-24" />
                  <button
                    type="button"
                    disabled={Boolean(item.resolved_at) || resolvingId === item.id}
                    onClick={() => handleResolve(item)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    {item.resolved_at ? 'Resolved' : resolvingId === item.id ? 'Resolving…' : 'Resolve'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Recent Login History + Recent Activities */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="Recent Login History"
          description="Latest authentication attempts for this account."
        >
          {profile.recent_logins.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-dashed border-line px-4 py-6 text-xs text-faint">
              <KeyRound className="size-4" aria-hidden="true" />
              No login attempts recorded yet.
            </div>
          ) : (
            <ul className="divide-y divide-line/70">
              {profile.recent_logins.map((login) => (
                <li key={login.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink">
                      {formatUtcTimestamp(login.created_at)}
                    </span>
                    <StatusBadge value={login.success ? 'Success' : 'Failed'} dot />
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-faint">
                    {login.ip_address || 'Unknown IP'}
                    {login.failure_reason ? ` · ${login.failure_reason}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Recent Resource Activities"
          description="Latest monitored actions recorded in user_activities."
        >
          {profile.recent_activities.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-dashed border-line px-4 py-6 text-xs text-faint">
              <Activity className="size-4" aria-hidden="true" />
              No resource activities recorded yet.
            </div>
          ) : (
            <ul className="divide-y divide-line/70">
              {profile.recent_activities.map((act) => (
                <li key={act.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-ink">
                      {act.action}
                      {act.resource_code ? ` · ${act.resource_code}` : ''}
                    </span>
                    <StatusBadge value={act.outcome} dot />
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-faint">
                    {formatUtcTimestamp(act.created_at)}
                    {act.ip_address ? ` · ${act.ip_address}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
