import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import StepUpMfaModal from '../components/mfa/StepUpMfaModal'
import TotpQrDisplay from '../components/mfa/TotpQrDisplay'
import Modal from '../components/ui/Modal'
import Panel from '../components/ui/Panel'
import { ErrorState, LoadingState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import { env } from '../config/env'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import {
  disableMfa,
  getMfaStatus,
  setupMfa,
  verifyMfaSetup,
} from '../services/mfaService'

export default function MfaSetupPage() {
  const { setMfaEnabledState } = useAuth()
  const { notify } = useToast()

  const [statusData, setStatusData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  const [setupPayload, setSetupPayload] = useState(null)
  const [setupOtp, setSetupOtp] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState(null)
  const [recoveryCodes, setRecoveryCodes] = useState([])
  const [copiedCodes, setCopiedCodes] = useState(false)

  const [disableOpen, setDisableOpen] = useState(false)
  const [disablePassword, setDisablePassword] = useState('')
  const [disableOtp, setDisableOtp] = useState('')
  const [disableError, setDisableError] = useState(null)

  const [stepUpOpen, setStepUpOpen] = useState(false)

  const fetchStatus = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const data = await getMfaStatus()
      setStatusData(data)
      setMfaEnabledState(Boolean(data.mfa_enabled))
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load MFA status.')
    } finally {
      setLoading(false)
    }
  }, [setMfaEnabledState])

  useEffect(() => {
    let active = true
    getMfaStatus()
      .then((data) => {
        if (!active) return
        setStatusData(data)
        setMfaEnabledState(Boolean(data.mfa_enabled))
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Unable to load MFA status.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [setMfaEnabledState])

  async function handleStartSetup() {
    setBusy(true)
    setFormError(null)
    setRecoveryCodes([])
    try {
      const payload = await setupMfa()
      setSetupPayload(payload)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to initialize TOTP setup.')
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifySetup(event) {
    event.preventDefault()
    setFormError(null)
    if (!/^\d{6}$/.test(setupOtp.trim())) {
      setFormError('Enter the 6-digit code displayed in your authenticator app.')
      return
    }

    setBusy(true)
    try {
      const res = await verifyMfaSetup({ otpCode: setupOtp.trim() })
      setSetupPayload(null)
      setSetupOtp('')
      setRecoveryCodes(res.recovery_codes ?? [])
      setStatusData({
        mfa_enabled: true,
        method_type: 'TOTP',
        recovery_codes_remaining: (res.recovery_codes ?? []).length,
      })
      setMfaEnabledState(true)
      notify({
        tone: 'success',
        title: 'TOTP MFA enabled',
        message: 'Save your single-use recovery codes in a secure location.',
      })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid verification code.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDisableSubmit(event) {
    event.preventDefault()
    setDisableError(null)
    if (!disablePassword || !/^\d{6}$/.test(disableOtp.trim())) {
      setDisableError('Current password and a valid 6-digit TOTP code are required.')
      return
    }

    setBusy(true)
    try {
      await disableMfa({ password: disablePassword, otpCode: disableOtp.trim() })
      setDisableOpen(false)
      setDisablePassword('')
      setDisableOtp('')
      setRecoveryCodes([])
      setStatusData({ mfa_enabled: false, method_type: null, recovery_codes_remaining: 0 })
      setMfaEnabledState(false)
      notify({
        tone: 'warning',
        title: 'TOTP MFA disabled',
        message: 'Protected resources requiring step-up MFA will deny access until re-enrolled.',
      })
    } catch (err) {
      setDisableError(err instanceof Error ? err.message : 'Unable to disable MFA.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyRecoveryCodes() {
    if (recoveryCodes.length === 0) return
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'))
      setCopiedCodes(true)
      window.setTimeout(() => setCopiedCodes(false), 2500)
    } catch {
      // Ignore clipboard failures.
    }
  }

  function handleDownloadRecoveryCodes() {
    if (recoveryCodes.length === 0) return
    const content = [
      'ZeroTrust (ABC Technologies) – Single-Use MFA Recovery Codes',
      'Store offline in a secure password manager. Each code works once.',
      '',
      ...recoveryCodes,
    ].join('\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'zerotrust-mfa-recovery-codes.txt'
    link.click()
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return <LoadingState title="Loading MFA configuration…" />
  }

  if (loadError) {
    return <ErrorState title="MFA settings unavailable" message={loadError} onRetry={fetchStatus} />
  }

  const enabled = Boolean(statusData?.mfa_enabled)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-faint">
          <span className="mr-2 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
            {env.useApi ? 'Live' : 'Fallback Mock'}
          </span>
          TOTP Multi-Factor Authentication &amp; Step-Up MFA readiness (`/api/mfa`)
        </p>
      </div>

      {/* Status overview */}
      <Panel
        title="Authenticator Status"
        description="TOTP MFA protects both initial login and medium-risk Step-Up PDP challenges."
        action={<StatusBadge value={enabled ? 'Active' : 'Pending'} dot />}
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-navy-850 text-cyan-300">
              {enabled ? (
                <ShieldCheck className="size-5 text-emerald-300" aria-hidden="true" />
              ) : (
                <KeyRound className="size-5 text-amber-300" aria-hidden="true" />
              )}
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">
                {enabled ? 'TOTP Multi-Factor Authentication is enabled' : 'MFA is not yet configured'}
              </p>
              <p className="mt-1 text-xs text-muted">
                {enabled
                  ? `Method: ${statusData.method_type || 'TOTP'} · Recovery codes remaining: ${statusData.recovery_codes_remaining ?? 0}`
                  : 'Enroll a TOTP authenticator app so you can satisfy Zero Trust Step-Up MFA challenges.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!enabled && !setupPayload && (
              <button
                type="button"
                disabled={busy}
                onClick={handleStartSetup}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-cyan-300 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                )}
                Enable TOTP MFA
              </button>
            )}

            {enabled && (
              <>
                <button
                  type="button"
                  onClick={() => setStepUpOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-xs font-medium text-amber-300 hover:bg-amber-400/20"
                >
                  <ShieldAlert className="size-3.5" aria-hidden="true" />
                  Test Step-Up MFA
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDisableError(null)
                    setDisableOpen(true)
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/25"
                >
                  <ShieldOff className="size-3.5" aria-hidden="true" />
                  Disable MFA
                </button>
              </>
            )}
          </div>
        </div>
      </Panel>

      {/* Active enrollment wizard */}
      {setupPayload && (
        <Panel
          title="Enroll TOTP Authenticator"
          description="Step 1: Add the key to your authenticator app. Step 2: Confirm with a live 6-digit code."
        >
          <div className="space-y-4">
            <TotpQrDisplay
              secret={setupPayload.secret}
              otpauthUri={setupPayload.otpauth_uri}
              qrCodeDataUrl={setupPayload.qr_code_data_url}
            />

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <form
              onSubmit={handleVerifySetup}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 sm:max-w-xs">
                <label htmlFor="setup-otp" className="block text-xs font-medium text-muted">
                  Initial 6-digit verification code
                </label>
                <input
                  id="setup-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={setupOtp}
                  onChange={(event) => setSetupOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-center font-mono text-base tracking-[0.4em] text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  )}
                  Verify &amp; activate
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSetupPayload(null)
                    setSetupOtp('')
                    setFormError(null)
                  }}
                  className="cursor-pointer rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-muted hover:text-ink"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </Panel>
      )}

      {/* One-time Recovery Codes display */}
      {recoveryCodes.length > 0 && (
        <Panel
          title="Save Your Single-Use Recovery Codes"
          description="Shown once after enrollment. Each code can be used once if you lose access to your authenticator."
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyRecoveryCodes}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-850 px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong"
              >
                {copiedCodes ? (
                  <>
                    <Check className="size-3.5 text-emerald-300" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" aria-hidden="true" />
                    Copy all
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadRecoveryCodes}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-400/20"
              >
                <Download className="size-3.5" aria-hidden="true" />
                Download .txt
              </button>
            </div>
          }
        >
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {recoveryCodes.map((code) => (
              <code
                key={code}
                className="rounded-lg border border-line bg-navy-950 px-3 py-2 text-center font-mono text-xs text-ink"
              >
                {code}
              </code>
            ))}
          </div>
        </Panel>
      )}

      {/* Disable MFA confirmation modal */}
      <Modal
        open={disableOpen}
        title="Disable Multi-Factor Authentication"
        description="Confirm your password and a live TOTP code to remove MFA protection from your account."
        size="sm"
        busy={busy}
        onClose={() => setDisableOpen(false)}
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setDisableOpen(false)}
              className="cursor-pointer rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="disable-mfa-form"
              disabled={busy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
              Confirm disable
            </button>
          </>
        }
      >
        <form id="disable-mfa-form" onSubmit={handleDisableSubmit} className="space-y-3.5">
          {disableError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
              <span>{disableError}</span>
            </div>
          )}
          <div>
            <label htmlFor="disable-mfa-pw" className="block text-xs font-medium text-muted">
              Current password
            </label>
            <input
              id="disable-mfa-pw"
              type="password"
              required
              value={disablePassword}
              onChange={(event) => setDisablePassword(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="disable-mfa-otp" className="block text-xs font-medium text-muted">
              6-digit TOTP code
            </label>
            <input
              id="disable-mfa-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={disableOtp}
              onChange={(event) => setDisableOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-center font-mono text-base tracking-[0.4em] text-ink focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </form>
      </Modal>

      {/* Reusable Step-Up MFA modal preview */}
      <StepUpMfaModal
        open={stepUpOpen}
        resourceName="Finance Management Portal (Step-Up Verification Test)"
        reasons={[
          'Medium contextual risk score (45/100) triggered adaptive MFA gate.',
          'Step-up token will be attached via X-Step-Up-Token for full PDP re-evaluation.',
        ]}
        onClose={() => setStepUpOpen(false)}
        onVerified={({ expires_at: expiresAt }) => {
          setStepUpOpen(false)
          notify({
            tone: 'success',
            title: 'Step-Up MFA token issued',
            message: `Short-lived step-up token stored (expires ${expiresAt ? new Date(expiresAt).toLocaleTimeString() : 'in 5 min'}).`,
          })
        }}
      />
    </div>
  )
}
