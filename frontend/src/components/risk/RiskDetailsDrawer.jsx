import { Info, KeyRound, Laptop, User, X } from 'lucide-react'
import { useEffect } from 'react'
import { DEFAULT_MFA_REEVALUATION_NOTE } from '../../config/riskConfig'
import { cx } from '../../utils/cx'
import RiskScoreBar from '../ui/RiskScoreBar'
import StatusBadge from '../ui/StatusBadge'

function formatUtc(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'UTC',
  })} UTC`
}

export default function RiskDetailsDrawer({ assessment, onClose }) {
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

  const factors = Array.isArray(assessment.factors) ? assessment.factors : []
  const triggeredCount = factors.filter((f) => f.triggered).length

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
              <h2 id="risk-drawer-title" className="font-mono text-sm font-semibold text-ink">
                {assessment.id}
              </h2>
              <StatusBadge value={assessment.risk_level} dot />
              <StatusBadge value={assessment.recommended_action} dot />
            </div>
            <p className="mt-1 font-mono text-xs text-faint">
              Evaluated {formatUtc(assessment.created_at)}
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
          {/* Score summary */}
          <section className="rounded-xl border border-line bg-navy-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
                Backend Contextual Risk Score
              </p>
              <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                Authoritative
              </span>
            </div>

            <RiskScoreBar score={assessment.score} size="md" showBand className="mt-3" />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 font-mono text-[10px] text-faint">
              <span>0–29 LOW</span>
              <span>30–69 MEDIUM</span>
              <span>70–89 HIGH</span>
              <span>90–100 CRITICAL</span>
            </div>
          </section>

          {/* User & Device Context */}
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-navy-950/50 p-4">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
                <User className="size-3.5 text-cyan-300" aria-hidden="true" />
                Evaluated User
              </h3>
              <p className="mt-2.5 truncate text-sm font-medium text-ink">
                {assessment.user?.full_name || 'Enterprise User'}
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-cyan-300">
                {assessment.user?.email || assessment.user_id}
              </p>
              {assessment.user?.department && (
                <p className="mt-1 text-xs text-faint">{assessment.user.department}</p>
              )}
            </div>

            <div className="rounded-xl border border-line bg-navy-950/50 p-4">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
                <Laptop className="size-3.5 text-cyan-300" aria-hidden="true" />
                Evaluated Device
              </h3>
              {assessment.device ? (
                <>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <p className="truncate font-mono text-sm font-medium text-ink">
                      {assessment.device.name}
                    </p>
                    <StatusBadge value={assessment.device.trust_status} dot />
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {assessment.device.os_family} · Trust {assessment.device.trust_score}/100
                  </p>
                </>
              ) : (
                <p className="mt-2.5 text-xs text-faint">
                  No registered device matched this evaluation.
                </p>
              )}
            </div>
          </section>

          {/* Factor breakdown */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
                Explainable Risk Factor Contributions
              </h3>
              <span className="font-mono text-[11px] text-muted">
                {triggeredCount} of {factors.length} triggered · Total {assessment.score}/100
              </span>
            </div>

            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <ul className="divide-y divide-line/70">
                {factors.map((factor) => (
                  <li key={factor.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cx(
                            'font-medium',
                            factor.triggered ? 'text-ink' : 'text-faint',
                          )}
                        >
                          {factor.label}
                        </span>
                        {factor.is_simulated && (
                          <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1 py-0.5 font-mono text-[9px] uppercase text-amber-300">
                            simulated
                          </span>
                        )}
                      </div>
                      <span
                        className={cx(
                          'shrink-0 font-mono text-xs',
                          factor.triggered ? 'text-rose-300' : 'text-faint',
                        )}
                      >
                        {factor.triggered ? `+${factor.contribution}` : '0'} / {factor.weight}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-navy-800">
                      <div
                        className={cx(
                          'h-full rounded-full',
                          factor.triggered ? 'bg-rose-400' : 'bg-transparent',
                        )}
                        style={{ width: factor.triggered ? '100%' : '0%' }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] leading-4 text-faint">{factor.detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Step-Up MFA re-evaluation rule */}
          <section className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] p-4">
            <div className="flex items-start gap-2.5 text-xs text-amber-200">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div>
                <p className="font-semibold">Zero Trust Re-Evaluation Guarantee</p>
                <p className="mt-1 leading-5 text-muted">{DEFAULT_MFA_REEVALUATION_NOTE}</p>
              </div>
            </div>
          </section>

          <div className="flex items-start gap-2 rounded-lg border border-line/80 bg-navy-850/70 px-3 py-2 text-[11px] leading-4 text-faint">
            <Info className="mt-0.5 size-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
            <span>
              Rule-based prototype scoring (`rule_based_prototype_v1`). The frontend never calculates
              or overrides risk scores locally.
            </span>
          </div>
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-line bg-navy-950/70 px-5 py-3 text-[11px] text-faint">
          <span>Read-only inspection · `/api/risk/assessments/{assessment.id.slice(0, 8)}…`</span>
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
