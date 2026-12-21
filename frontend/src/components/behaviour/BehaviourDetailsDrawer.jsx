import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  Laptop,
  Radar,
  ShieldAlert,
  User,
  X,
} from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../utils/cx'
import AnomalyScoreBar from '../ui/AnomalyScoreBar'
import StatusBadge from '../ui/StatusBadge'

export default function BehaviourDetailsDrawer({
  anomaly,
  userAnomalies = [],
  disableEscape = false,
  onSelectAnomaly,
  onClose,
  onInvestigate,
  onReview,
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

  const baselineRows = [
    { label: 'Typical login hours', value: anomaly.baseline.typicalHours },
    { label: 'Typical locations', value: anomaly.baseline.typicalLocations },
    { label: 'Typical devices', value: anomaly.baseline.typicalDevices },
    { label: 'File & resource volume', value: anomaly.baseline.typicalFileVolume },
    { label: 'Access frequency', value: anomaly.baseline.typicalFrequency },
  ]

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
                {anomaly.id}
              </h2>
              <StatusBadge value={anomaly.severity} dot />
              <StatusBadge value={anomaly.investigationStatus} dot />
            </div>
            <p className="mt-1 truncate font-mono text-xs text-faint">
              {anomaly.user.username} · {anomaly.activityType} · {anomaly.detectedDisplay}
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
          {/* Anomaly score & severity */}
          <section className="rounded-xl border border-line bg-navy-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
                Anomaly Score &amp; Severity
              </p>
              <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                Simulated UEBA · Mock
              </span>
            </div>

            <AnomalyScoreBar score={anomaly.anomalyScore} size="md" showTier className="mt-3" />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-xs text-faint">
              <span>
                Deviation from baseline:{' '}
                <span className="font-mono text-ink">{anomaly.deviation}</span>
              </span>
              <span>
                Scenario: <span className="text-muted">{anomaly.activityType}</span>
              </span>
            </div>
          </section>

          {/* Explanation of detected behaviour */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <AlertTriangle className="size-3.5 text-amber-300" aria-hidden="true" />
              Explanation of Detected Behaviour
            </h3>
            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <p className="text-xs font-medium text-ink">{anomaly.summary}</p>
              <p className="mt-2 text-xs leading-5 text-muted">{anomaly.explanation}</p>
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-line/80 bg-navy-850/70 px-3 py-2 text-[11px] leading-4 text-faint">
                <Info className="mt-0.5 size-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                <span>
                  Simulated explanation for UI preview only — no real machine learning model or
                  live anomaly detection engine is running in the frontend.
                </span>
              </div>
            </div>
          </section>

          {/* User information */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <User className="size-3.5 text-cyan-300" aria-hidden="true" />
              User Information
            </h3>
            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ink">{anomaly.user.fullName}</p>
                  <p className="mt-0.5 font-mono text-xs text-cyan-300">{anomaly.user.username}</p>
                </div>
                <StatusBadge value={anomaly.user.accountStatus} dot />
              </div>
              <dl className="mt-3 divide-y divide-line/70 border-t border-line/70 text-xs">
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-faint">Role</dt>
                  <dd className="text-right text-ink">{anomaly.user.role}</dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-faint">Department</dt>
                  <dd className="text-right text-ink">{anomaly.user.department}</dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-faint">Email</dt>
                  <dd className="text-right font-mono text-ink">{anomaly.user.email}</dd>
                </div>
                <div className="flex justify-between gap-4 py-2 pb-0">
                  <dt className="text-faint">Monitored Since</dt>
                  <dd className="text-right font-mono text-ink">{anomaly.user.monitoredSince}</dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Normal behaviour baseline */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              Normal Behaviour Baseline (Simulated)
            </h3>
            <dl className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50 px-4">
              {baselineRows.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4 py-2.5 text-xs">
                  <dt className="shrink-0 text-faint">{row.label}</dt>
                  <dd className="text-right text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Related risk assessment */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <ShieldAlert className="size-3.5 text-cyan-300" aria-hidden="true" />
              Related Risk Assessment
            </h3>
            {anomaly.relatedRiskAssessment ? (
              <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">
                      {anomaly.relatedRiskAssessment.id}
                    </span>
                    <StatusBadge value={anomaly.relatedRiskAssessment.riskLevel} dot />
                    <StatusBadge value={anomaly.relatedRiskAssessment.decision} dot />
                  </div>
                  <Link
                    to="/risk"
                    className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
                  >
                    Open Risk Assessment
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <p className="mt-2 text-xs text-muted">{anomaly.relatedRiskAssessment.summary}</p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2 font-mono text-[11px] text-faint">
                  <span>Resource: {anomaly.relatedRiskAssessment.resource}</span>
                  <span>Risk score: {anomaly.relatedRiskAssessment.riskScore}/100</span>
                </div>
              </div>
            ) : (
              <p className="mt-2.5 rounded-xl border border-line bg-navy-950/50 px-4 py-3 text-xs text-faint">
                No linked risk assessment recorded for this simulated anomaly.
              </p>
            )}
          </section>

          {/* Detected anomalies for this user */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              Detected Anomalies for {anomaly.user.username} ({userAnomalies.length})
            </h3>
            <ul className="mt-2.5 space-y-2">
              {userAnomalies.map((item) => {
                const isCurrent = item.id === anomaly.id
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectAnomaly(item.id)}
                      className={cx(
                        'flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors',
                        isCurrent
                          ? 'border-cyan-400/50 bg-navy-850'
                          : 'border-line bg-navy-950/50 hover:border-line-strong',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-medium text-ink">{item.id}</span>
                          <span className="text-xs text-muted">{item.activityType}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-faint">
                          {item.detectedDisplay} · Score {item.anomalyScore}/100
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <StatusBadge value={item.severity} />
                        <StatusBadge value={item.investigationStatus} />
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          {/* Recent login history */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              Recent Login History
            </h3>
            <ul className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50">
              {anomaly.recentLogins.map((login, index) => (
                <li key={`${login.time}-${index}`} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink">{login.time}</span>
                    <div className="flex items-center gap-1.5">
                      {login.flagged && (
                        <span className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-rose-200">
                          Flagged
                        </span>
                      )}
                      <StatusBadge value={login.outcome} />
                    </div>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-faint">
                    {login.ip} · {login.location} · {login.device}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          {/* Device usage history */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <Laptop className="size-3.5 text-cyan-300" aria-hidden="true" />
              Device Usage History
            </h3>
            <ul className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50">
              {anomaly.deviceHistory.map((dev) => (
                <li key={dev.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-medium text-ink">{dev.name}</p>
                    <p className="mt-0.5 truncate text-[11px] text-faint">
                      {dev.type} · {dev.os} · {dev.sessions} sessions · Last seen {dev.lastSeen}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge value={dev.trustStatus} dot />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Activity timeline */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <Activity className="size-3.5 text-cyan-300" aria-hidden="true" />
              Activity Timeline
            </h3>
            <ol className="mt-2.5 space-y-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              {anomaly.timeline.map((step, index) => (
                <li key={`${step.event}-${index}`} className="relative flex gap-3 pb-2.5 last:pb-0">
                  <div className="flex flex-col items-center">
                    <span className="mt-1 size-2 rounded-full bg-cyan-400" aria-hidden="true" />
                    {index < anomaly.timeline.length - 1 && (
                      <span className="mt-1 w-px flex-1 bg-line" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-xs font-medium text-ink">{step.event}</p>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-faint">
                        <Clock className="size-3" aria-hidden="true" />
                        {step.time}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-5 text-muted">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <footer className="border-t border-line bg-navy-950/70 px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-faint">Actions update mock state only</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  anomaly.investigationStatus === 'Investigating' ||
                  anomaly.investigationStatus === 'Resolved'
                }
                onClick={() => onInvestigate(anomaly)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Radar className="size-3.5" aria-hidden="true" />
                Investigate
              </button>
              <button
                type="button"
                disabled={
                  anomaly.investigationStatus === 'Reviewed' ||
                  anomaly.investigationStatus === 'Resolved'
                }
                onClick={() => onReview(anomaly)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-400/10 px-3 py-1.5 text-xs font-medium text-violet-300 transition-colors hover:bg-violet-400/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ClipboardCheck className="size-3.5" aria-hidden="true" />
                Mark reviewed
              </button>
              <button
                type="button"
                disabled={anomaly.investigationStatus === 'Resolved'}
                onClick={() => onResolve(anomaly)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Resolve
              </button>
            </div>
          </div>
        </footer>
      </aside>
    </div>
  )
}
