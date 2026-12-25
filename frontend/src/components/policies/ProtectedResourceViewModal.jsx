import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react'
import { formatAccessTimestamp } from '../../config/policyConfig'
import Modal from '../ui/Modal'
import RiskScoreBar from '../ui/RiskScoreBar'
import StatusBadge from '../ui/StatusBadge'

/**
 * Displays the granted ABC Technologies protected resource portal along with the
 * authoritative Zero Trust PDP decision summary after `decision === "ALLOW"`.
 */
export default function ProtectedResourceViewModal({
  open,
  resource,
  decision,
  portalData,
  onClose,
}) {
  if (!open || !resource || !decision) return null

  const highlights =
    portalData?.resource?.portal_highlights ??
    resource.portal_highlights ?? [
      { label: 'Portal Code', value: resource.code },
      { label: 'Department', value: resource.department },
      { label: 'Enforcement', value: 'PEP Active' },
    ]

  return (
    <Modal
      open={open}
      title={resource.name}
      description={`ABC Technologies · ${resource.department} · Protected by Zero Trust PEP`}
      size="lg"
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-cyan-300"
        >
          Close portal session
        </button>
      }
    >
      <div className="space-y-4">
        {/* Decision Banner */}
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-300" aria-hidden="true" />
              <span className="text-xs font-semibold text-emerald-200">
                Zero Trust Access Granted
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge value="ALLOW" dot />
              <StatusBadge value={resource.sensitivity} />
              {decision.step_up_verified && (
                <span className="inline-flex items-center gap-1 rounded border border-cyan-400/35 bg-cyan-400/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                  <KeyRound className="size-3" aria-hidden="true" />
                  STEP-UP VERIFIED
                </span>
              )}
            </div>
          </div>

          <div className="mt-3 grid gap-3 border-t border-emerald-400/20 pt-3 sm:grid-cols-2">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-emerald-200/70">
                Contextual Risk Evaluation
              </p>
              {decision.risk_score !== null && decision.risk_score !== undefined ? (
                <RiskScoreBar score={decision.risk_score} className="mt-1.5 max-w-[180px]" />
              ) : (
                <p className="mt-1 font-mono text-xs text-emerald-100">Verified within policy cap</p>
              )}
            </div>
            <div className="text-xs text-emerald-100/90">
              <p className="text-[10px] uppercase tracking-wider text-emerald-200/70">
                Audit Reference
              </p>
              <p className="mt-1 font-mono text-[11px]">
                Request: {decision.access_request_id || decision.id || 'Logged'}
              </p>
              <p className="font-mono text-[11px] text-emerald-200/80">
                {formatAccessTimestamp(portalData?.granted_at ?? decision.created_at)}
              </p>
            </div>
          </div>

          {Array.isArray(decision.reasons) && decision.reasons.length > 0 && (
            <ul className="mt-3 space-y-1 border-t border-emerald-400/20 pt-2.5 text-xs text-emerald-100/90">
              {decision.reasons.map((reason, idx) => (
                <li key={`${reason}-${idx}`} className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Simulated Enterprise Portal Content */}
        <div className="rounded-xl border border-line bg-navy-950/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              ABC Technologies Workspace Snapshot
            </p>
            <span className="font-mono text-[10px] text-cyan-300">
              {resource.required_permission}
            </span>
          </div>
          {resource.description && (
            <p className="mt-1.5 text-xs leading-5 text-muted">{resource.description}</p>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {highlights.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-line bg-navy-900 px-3 py-2.5"
              >
                <p className="text-[10px] uppercase tracking-wider text-faint">{item.label}</p>
                <p className="mt-1 font-mono text-xs font-medium text-ink">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}
