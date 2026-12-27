import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Info,
  KeyRound,
  User,
  X,
} from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  formatAnomalyType,
  formatUtcTimestamp,
  getAnomalyRuleSummary,
} from '../../config/analyticsConfig'
import AnomalyScoreBar from '../ui/AnomalyScoreBar'
import StatusBadge from '../ui/StatusBadge'

function formatSignalValue(value) {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export default function BehaviourDetailsDrawer({
  anomaly,
  userProfile = null,
  loadingProfile = false,
  disableEscape = false,
  onSelectAnomaly,
  onClose,
  onResolve,
}) {
  useEffect(() => {
    if (!anomaly || disableEscape) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [anomaly, disableEscape, onClose])

  if (!anomaly) return null

  const signalEntries = Object.entries(anomaly.signal_data ?? {})
  const baseline = userProfile?.baseline
  const recentLogins = userProfile?.recent_logins ?? []
  const recentAnomalies = userProfile?.recent_anomalies ?? []

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-[1px]"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="behaviour-drawer-title"
        className="flex h-full w-full max-w-xl flex-col border-l border-line bg-navy-900 shadow-2xl shadow-black/60"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="behaviour-drawer-title" className="font-mono text-base font-semibold text-ink">
                {anomaly.id.slice(0, 8)}
              </h2>
              <StatusBadge value={anomaly.severity} dot />
              <StatusBadge value={anomaly.resolved_at ? 'RESOLVED' : 'OPEN'} dot />
            </div>
            <p className="mt-1 truncate font-mono text-xs text-faint">
              {anomaly.user?.email ?? anomaly.user_id} · {formatAnomalyType(anomaly.anomaly_type)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close behaviour details"
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-faint hover:bg-navy-800 hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="app-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Score & Rule metadata */}
          <section className="rounded-xl border border-line bg-navy-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
                Anomaly Score &amp; Severity
              </p>
              <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                rule_based_uba_v1
              </span>
            </div>

            <AnomalyScoreBar score={anomaly.score} size="md" showTier className="mt-3" />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-xs text-faint">
              <span>
                Detected: <span className="font-mono text-ink">{formatUtcTimestamp(anomaly.detected_at)}</span>
              </span>
              {anomaly.resolved_at && (
                <span>
                  Resolved: <span className="font-mono text-emerald-300">{formatUtcTimestamp(anomaly.resolved_at)}</span>
                </span>
              )}
            </div>
          </section>

          {/* Explanation & Evidence */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <AlertTriangle className="size-3.5 text-amber-300" aria-hidden="true" />
              Rule-Based Detection Evidence
            </h3>
            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <p className="text-xs font-medium text-ink">{formatAnomalyType(anomaly.anomaly_type)}</p>
              <p className="mt-1.5 text-xs leading-5 text-muted">{anomaly.description}</p>
              <p className="mt-2 font-mono text-[11px] text-faint">
                Rule threshold: {getAnomalyRuleSummary(anomaly.anomaly_type)}
              </p>

              {signalEntries.length > 0 && (
                <dl className="mt-3 divide-y divide-line/70 border-t border-line/70 pt-1 text-xs">
                  {signalEntries.map(([key, value]) => (
                    <div key={key} className="flex items-start justify-between gap-4 py-1.5">
                      <dt className="font-mono text-[11px] text-faint">{key}</dt>
                      <dd className="text-right font-mono text-[11px] text-ink">
                        {formatSignalValue(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              <div className="mt-3 flex items-start gap-2 rounded-lg border border-line/80 bg-navy-850/70 px-3 py-2 text-[11px] leading-4 text-faint">
                <Info className="mt-0.5 size-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                <span>
                  Evaluated authoritatively on the FastAPI backend using deterministic UBA rules
                  (no ML model claimed).
                </span>
              </div>
            </div>
          </section>

          {/* User Identity & Full Profile Link */}
          <section>
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
                <User className="size-3.5 text-cyan-300" aria-hidden="true" />
                User Profile &amp; Baseline
              </h3>
              <Link
                to={`/behaviour/users/${anomaly.user_id}`}
                onClick={onClose}
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
              >
                Full Behaviour Page
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <p className="text-sm font-medium text-ink">
                {userProfile?.user?.full_name ?? anomaly.user?.full_name ?? 'User'}
              </p>
              <p className="mt-0.5 font-mono text-xs text-cyan-300">
                {userProfile?.user?.email ?? anomaly.user?.email ?? anomaly.user_id}
              </p>

              {loadingProfile && !baseline ? (
                <div className="mt-3 space-y-2">
                  <div className="h-4 w-48 animate-pulse rounded bg-navy-800" />
                  <div className="h-4 w-64 animate-pulse rounded bg-navy-800" />
                </div>
              ) : baseline ? (
                <dl className="mt-3 divide-y divide-line/70 border-t border-line/70 text-xs">
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-faint">Typical login hours (UTC)</dt>
                    <dd className="text-right font-mono text-ink">{baseline.typical_hours_utc}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-faint">Known subnets</dt>
                    <dd className="text-right font-mono text-ink">
                      {baseline.known_subnets.length > 0 ? baseline.known_subnets.join(', ') : 'None yet'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2">
                    <dt className="text-faint">Registered devices</dt>
                    <dd className="text-right font-mono text-ink">{baseline.known_device_count}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2 pb-0">
                    <dt className="text-faint">Logins / Failed / Activities</dt>
                    <dd className="text-right font-mono text-ink">
                      {baseline.total_logins} / {baseline.failed_logins} / {baseline.total_activities}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-xs text-faint">
                  Baseline summary unavailable for this user.
                </p>
              )}
            </div>
          </section>

          {/* Recent User Anomalies */}
          {recentAnomalies.length > 0 && (
            <section>
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
                <Activity className="size-3.5 text-cyan-300" aria-hidden="true" />
                Recent Anomalies for User ({recentAnomalies.length})
              </h3>
              <ul className="mt-2.5 space-y-2">
                {recentAnomalies.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectAnomaly(item)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-navy-950/50 px-3.5 py-2.5 text-left transition-colors hover:border-line-strong"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-ink">
                          {formatAnomalyType(item.anomaly_type)}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-faint">
                          {formatUtcTimestamp(item.detected_at)} · Score {item.score}/100
                        </p>
                      </div>
                      <StatusBadge value={item.severity} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Recent Logins */}
          {recentLogins.length > 0 && (
            <section>
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
                <KeyRound className="size-3.5 text-cyan-300" aria-hidden="true" />
                Recent Login Attempts
              </h3>
              <ul className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50">
                {recentLogins.slice(0, 5).map((login) => (
                  <li key={login.id} className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-ink">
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
            </section>
          )}
        </div>

        <footer className="border-t border-line bg-navy-950/70 px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              to={`/behaviour/users/${anomaly.user_id}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink"
            >
              Open Full User Profile
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              disabled={Boolean(anomaly.resolved_at)}
              onClick={() => onResolve(anomaly)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              {anomaly.resolved_at ? 'Resolved' : 'Resolve Anomaly'}
            </button>
          </div>
        </footer>
      </aside>
    </div>
  )
}
