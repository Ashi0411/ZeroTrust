import { AlertTriangle, Info, KeyRound, Loader2, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { verifyStepUpMfa } from '../../services/mfaService'
import Modal from '../ui/Modal'
import StatusBadge from '../ui/StatusBadge'

/**
 * Reusable Step-Up MFA Verification Modal.
 *
 * Triggered whenever the PDP returns `decision: "STEP_UP_MFA"` on a protected
 * resource access request. Submits a fresh 6-digit TOTP `otp_code` to
 * `POST /api/mfa/step-up`, stores the short-lived `step_up_token`, and invokes
 * `onVerified` so the caller re-submits `/api/access/request` for full policy
 * and risk re-evaluation.
 */
export default function StepUpMfaModal({
  open,
  resourceName,
  accessRequestId = null,
  reasons = [],
  onVerified,
  onClose,
}) {
  const [otpCode, setOtpCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  function handleDismiss() {
    if (submitting) return
    setError(null)
    setOtpCode('')
    onClose()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)

    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError('Enter the 6-digit code from your authenticator app.')
      return
    }

    setSubmitting(true)
    try {
      const result = await verifyStepUpMfa({
        accessRequestId,
        otpCode: otpCode.trim(),
      })
      setOtpCode('')
      await onVerified?.(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Step-up MFA verification failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Step-Up MFA Verification Required"
      description={
        resourceName
          ? `Additional authentication is required before re-evaluating access to ${resourceName}.`
          : 'Additional authentication is required by the Zero Trust Policy Decision Point.'
      }
      size="md"
      busy={submitting}
      onClose={handleDismiss}
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={handleDismiss}
            className="cursor-pointer rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="step-up-mfa-form"
            disabled={submitting}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-amber-300 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Verifying…
              </>
            ) : (
              <>
                <KeyRound className="size-3.5" aria-hidden="true" />
                Verify &amp; re-evaluate access
              </>
            )}
          </button>
        </>
      }
    >
      <form id="step-up-mfa-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-xs">
          <span className="flex items-center gap-2 font-medium text-amber-200">
            <ShieldAlert className="size-4 shrink-0 text-amber-300" aria-hidden="true" />
            {resourceName || 'Protected Resource Request'}
          </span>
          <StatusBadge value="STEP_UP_MFA" dot />
        </div>

        {reasons.length > 0 && (
          <div className="rounded-lg border border-line bg-navy-950/60 px-3.5 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-faint">
              PDP Decision Reasons
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-muted">
              {reasons.map((reason, idx) => (
                <li key={`${reason}-${idx}`}>{reason}</li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label htmlFor="stepup-otp" className="block text-xs font-medium text-muted">
            6-digit TOTP authenticator code
          </label>
          <input
            id="stepup-otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            value={otpCode}
            onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-line/80 bg-navy-850/70 px-3 py-2 text-[11px] leading-4 text-faint">
          <Info className="mt-0.5 size-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
          <span>
            Completing step-up MFA issues a short-lived token and triggers full policy, device
            trust, and risk re-evaluation. Mandatory DENY overrides cannot be bypassed by MFA.
          </span>
        </div>
      </form>
    </Modal>
  )
}
