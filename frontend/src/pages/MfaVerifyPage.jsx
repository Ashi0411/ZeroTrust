import { AlertTriangle, KeyRound, Loader2, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'

export default function MfaVerifyPage() {
  const { completeMfaLogin } = useAuth()
  const { notify } = useToast()
  const location = useLocation()
  const navigate = useNavigate()

  const mfaToken = location.state?.mfaToken || ''
  const email = location.state?.email || ''
  const redirectTo = location.state?.from || '/'

  const [useRecovery, setUseRecovery] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)

    if (!useRecovery && !/^\d{6}$/.test(otpCode.trim())) {
      setError('Enter the 6-digit code from your authenticator app.')
      return
    }
    if (useRecovery && recoveryCode.trim().length < 6) {
      setError('Enter a valid recovery code.')
      return
    }

    setSubmitting(true)
    try {
      const user = await completeMfaLogin({
        mfaToken,
        otpCode: useRecovery ? '' : otpCode.trim(),
        recoveryCode: useRecovery ? recoveryCode.trim() : '',
        email,
      })
      notify({
        tone: 'success',
        title: 'MFA verified',
        message: `Session verified for ${user?.email || email || 'authenticated user'}.`,
      })
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MFA verification failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-300">
          <KeyRound className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-lg font-semibold text-ink">Multi-Factor Verification</h1>
          <p className="mt-1 text-xs leading-5 text-faint">
            {email
              ? `Verify your authenticator code for ${email} to establish a Zero Trust session.`
              : 'Enter the 6-digit code from your authenticator app or a recovery code.'}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {useRecovery ? (
          <div>
            <label htmlFor="mfa-recovery-input" className="block text-xs font-medium text-muted">
              Recovery code
            </label>
            <input
              id="mfa-recovery-input"
              type="text"
              autoFocus
              value={recoveryCode}
              onChange={(event) => setRecoveryCode(event.target.value)}
              placeholder="e.g. ZT9A-4K2M"
              className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2.5 font-mono text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="mfa-otp-input" className="block text-xs font-medium text-muted">
              6-digit TOTP code
            </label>
            <input
              id="mfa-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              value={otpCode}
              onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2.5 text-center font-mono text-xl tracking-[0.45em] text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setError(null)
            setUseRecovery((value) => !value)
          }}
          className="cursor-pointer text-xs font-medium text-cyan-300 hover:text-cyan-200"
        >
          {useRecovery ? 'Use 6-digit authenticator app code' : 'Lost your device? Use a recovery code'}
        </button>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-navy-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Verifying code…
            </>
          ) : (
            <>
              <ShieldCheck className="size-4" aria-hidden="true" />
              Verify and continue
            </>
          )}
        </button>
      </form>

      <div className="border-t border-line pt-4 text-center text-xs text-faint">
        <Link to="/login" className="font-medium text-cyan-300 hover:text-cyan-200">
          Cancel and return to sign in
        </Link>
      </div>
    </div>
  )
}
