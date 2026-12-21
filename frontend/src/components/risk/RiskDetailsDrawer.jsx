import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  KeyRound,
  Laptop,
  Lock,
  ShieldAlert,
  User,
  X,
  XCircle,
} from 'lucide-react'
import { useEffect } from 'react'
import { PROTOTYPE_RISK_FACTORS, riskSnapshotMeta } from '../../data/riskAssessments'
import { cx } from '../../utils/cx'
import RiskScoreBar from '../ui/RiskScoreBar'
import StatusBadge from '../ui/StatusBadge'

const policyIcons = {
  Pass: { icon: CheckCircle2, className: 'text-emerald-300' },
  Warning: { icon: AlertTriangle, className: 'text-amber-300' },
  Fail: { icon: XCircle, className: 'text-rose-300' },
}

export default function RiskDetailsDrawer({
  assessment,
  factorCatalog = PROTOTYPE_RISK_FACTORS,
  mfaReevaluationNote = riskSnapshotMeta.mfaReevaluationNote,
  onClose,
}) {
  useEffect(() => {
    if (!assessment) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [assessment, onClose])

  if (!assessment) return null

  const triggeredMap = new Map((assessment.factors ?? []).map((factor) => [factor.id, factor]))
  const triggeredCount = assessment.factors?.length ?? 0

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
        aria-labelledby="risk-drawer-title"
        className="flex h-full w-full max-w-xl flex-col border-l border-line bg-navy-900 shadow-2xl shadow-black/60"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="risk-drawer-title" className="font-mono text-base font-semibold text-ink">
                {assessment.id}
              </h2>
              <StatusBadge value={assessment.riskLevel} dot />
              <StatusBadge value={assessment.decision} dot />
              {assessment.policyOverride && <StatusBadge value="Override" />}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-faint">
              <span>{assessment.timestampDisplay}</span>
              <span>·</span>
              <span>{assessment.timestampRelative}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close risk assessment details"
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-faint hover:bg-navy-800 hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="app-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Mock notice & overall risk score */}
          <section className="rounded-xl border border-line bg-navy-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
                Overall Risk Score
              </p>
              <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                Mock Assessment
              </span>
            </div>

            <RiskScoreBar score={assessment.riskScore} size="md" showBand className="mt-3" />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 font-mono text-[11px] text-faint">
              <span>0–29 Low</span>
              <span>30–69 Medium</span>
              <span>70–100 High</span>
            </div>
          </section>

          {/* Policy override callout when applicable */}
          {assessment.policyOverride && (
            <section className="rounded-xl border border-violet-400/35 bg-violet-400/10 p-4">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-violet-300" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-violet-200">
                    Mandatory Policy Override Active
                  </p>
                  <p className="mt-1 text-xs leading-5 text-ink">
                    {assessment.overrideReason}
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    Mandatory policy violations, revoked accounts, and blocked devices always
                    override risk-based decisions.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Decision explanation */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              Decision Explanation
            </h3>
            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-faint">Issued Access Decision</span>
                <StatusBadge value={assessment.decision} dot />
              </div>
              <p className="mt-2.5 text-xs leading-5 text-muted">{assessment.decisionExplanation}</p>
            </div>
          </section>

          {/* MFA requirement & re-evaluation rule */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <KeyRound className="size-3.5 text-cyan-300" aria-hidden="true" />
              MFA Requirement
            </h3>
            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-ink">{assessment.mfaRequirement.method}</p>
                  <p className="mt-1 text-xs leading-5 text-muted">
                    {assessment.mfaRequirement.detail}
                  </p>
                </div>
                <StatusBadge value={assessment.mfaRequirement.status} />
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2 text-[11px] leading-4 text-amber-200">
                <Info className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <span>{mfaReevaluationNote}</span>
              </div>
            </div>
          </section>

          {/* Requested resource & user/device info */}
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-navy-950/50 p-4">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
                <User className="size-3.5 text-cyan-300" aria-hidden="true" />
                User Information
              </h3>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <p className="truncate text-sm font-medium text-ink">{assessment.user.fullName}</p>
                <StatusBadge value={assessment.user.accountStatus} dot />
              </div>
              <p className="mt-1 font-mono text-xs text-cyan-300">{assessment.user.username}</p>
              <p className="mt-1 text-xs text-faint">{assessment.user.department}</p>
            </div>

            <div className="rounded-xl border border-line bg-navy-950/50 p-4">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
                <Laptop className="size-3.5 text-cyan-300" aria-hidden="true" />
                Device Information
              </h3>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <p className="truncate font-mono text-sm font-medium text-ink">
                  {assessment.device.name}
                </p>
                <StatusBadge value={assessment.device.trustStatus} dot />
              </div>
              <p className="mt-1 text-xs text-muted">
                {assessment.device.type} · {assessment.device.os}
              </p>
              <p className="mt-1 font-mono text-[11px] text-faint">
                {assessment.device.ipAddress} · {assessment.device.location}
              </p>
            </div>
          </section>

          {/* Requested Resource */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <Lock className="size-3.5 text-cyan-300" aria-hidden="true" />
              Requested Resource
            </h3>
            <dl className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50 px-4">
              <div className="flex items-center justify-between gap-4 py-2.5 text-xs">
                <dt className="text-faint">Resource Path</dt>
                <dd className="font-mono text-ink">{assessment.resource.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5 text-xs">
                <dt className="text-faint">Action</dt>
                <dd className="font-mono text-ink">{assessment.resource.action}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5 text-xs">
                <dt className="text-faint">Classification</dt>
                <dd className="text-ink">{assessment.resource.sensitivity}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5 text-xs">
                <dt className="text-faint">Device ID</dt>
                <dd className="font-mono text-ink">{assessment.device.id}</dd>
              </div>
            </dl>
          </section>

          {/* Individual risk factor contributions */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
                Individual Risk Factor Contributions
              </h3>
              <span className="font-mono text-[11px] text-muted">
                {triggeredCount} of {factorCatalog.length} triggered · Total {assessment.riskScore}
              </span>
            </div>

            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <div className="mb-3 flex items-start gap-2 rounded-lg border border-line/80 bg-navy-850/70 px-3 py-2 text-[11px] leading-4 text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <span>
                  Illustrative prototype weights (not production-calibrated). Backend scores are
                  authoritative once API integration is enabled.
                </span>
              </div>

              <ul className="divide-y divide-line/70">
                {factorCatalog.map((catalogFactor) => {
                  const triggered = triggeredMap.get(catalogFactor.id)
                  const contribution = triggered ? triggered.weight : 0

                  return (
                    <li key={catalogFactor.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span
                          className={cx(
                            'font-medium',
                            triggered ? 'text-ink' : 'text-faint',
                          )}
                        >
                          {catalogFactor.label}
                        </span>
                        <span
                          className={cx(
                            'shrink-0 font-mono text-xs',
                            triggered ? 'text-rose-300' : 'text-faint',
                          )}
                        >
                          {triggered ? `+${contribution}` : '0'} / {catalogFactor.weight}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-navy-800">
                        <div
                          className={cx(
                            'h-full rounded-full',
                            triggered ? 'bg-rose-400' : 'bg-transparent',
                          )}
                          style={{ width: triggered ? '100%' : '0%' }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-faint">
                        {triggered ? triggered.detail : 'Not triggered in this mock assessment.'}
                      </p>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>

          {/* Policy evaluation results */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              Policy Evaluation Results
            </h3>
            <ul className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50 px-4">
              {assessment.policyEvaluations.map((policy) => {
                const PolicyMeta = policyIcons[policy.result] ?? policyIcons.Warning
                const PolicyIcon = PolicyMeta.icon
                return (
                  <li key={policy.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <PolicyIcon
                        className={cx('mt-0.5 size-4 shrink-0', PolicyMeta.className)}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-medium text-ink">{policy.name}</p>
                          {policy.mandatory && (
                            <span className="rounded border border-line bg-navy-850 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-faint">
                              Mandatory
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-4 text-faint">{policy.detail}</p>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge value={policy.result} />
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          {/* Assessment timeline */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <Activity className="size-3.5 text-cyan-300" aria-hidden="true" />
              Assessment Timeline
            </h3>
            <ol className="mt-2.5 space-y-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              {assessment.timeline.map((step, index) => (
                <li
                  key={`${step.stage}-${index}`}
                  className="relative flex gap-3 pb-2.5 last:pb-0"
                >
                  <div className="flex flex-col items-center">
                    <span className="mt-1 size-2 rounded-full bg-cyan-400" aria-hidden="true" />
                    {index < assessment.timeline.length - 1 && (
                      <span className="mt-1 w-px flex-1 bg-line" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-xs font-medium text-ink">{step.stage}</p>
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

        <footer className="flex items-center justify-between gap-3 border-t border-line bg-navy-950/70 px-5 py-3 text-[11px] text-faint">
          <span>Read-only inspection · Backend decisions are authoritative in live mode</span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-line bg-navy-850 px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-navy-800"
          >
            Close
          </button>
        </footer>
      </aside>
    </div>
  )
}
