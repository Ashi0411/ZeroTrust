import { AlertTriangle, CheckCircle2, Loader2, Mail } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { requestPasswordReset } from '../services/authService'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid work email address.')
      return
    }

    setSubmitting(true)
    try {
      const response = await requestPasswordReset({ email: email.trim().toLowerCase() })
      setResult(response)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request password reset.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-ink">Forgot password</h1>
        <p className="mt-1 text-xs leading-5 text-faint">
          Enter your corporate email to initiate a time-limited password recovery token.
        </p>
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

      {result ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-400/35 bg-emerald-400/10 px-3.5 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>{result.message}</span>
          </div>

          {result.demo_reset_token && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3.5 py-3 text-xs text-amber-200">
              <p className="font-semibold">Dev-only simulated delivery token:</p>
              <p className="mt-1 break-all font-mono text-[11px] text-ink">
                {result.demo_reset_token}
              </p>
              <Link
                to={`/reset-password?token=${encodeURIComponent(result.demo_reset_token)}`}
                className="mt-2 inline-block font-medium text-cyan-300 hover:text-cyan-200"
              >
                Continue to reset password →
              </Link>
            </div>
          )}

          <Link
            to="/reset-password"
            className="inline-flex w-full items-center justify-center rounded-lg border border-line bg-navy-850 px-4 py-2 text-xs font-medium text-ink hover:border-line-strong hover:bg-navy-800"
          >
            I already have a reset token
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-medium text-muted">
              Work email
            </label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
                aria-hidden="true"
              />
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@abctech.com"
                className="w-full rounded-lg border border-line bg-navy-950 py-2.5 pl-9 pr-3 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-navy-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Sending instructions…
              </>
            ) : (
              'Request password reset'
            )}
          </button>
        </form>
      )}

      <div className="border-t border-line pt-4 text-center text-xs text-faint">
        Remembered your password?{' '}
        <Link to="/login" className="font-medium text-cyan-300 hover:text-cyan-200">
          Back to sign in
        </Link>
      </div>
    </div>
  )
}
