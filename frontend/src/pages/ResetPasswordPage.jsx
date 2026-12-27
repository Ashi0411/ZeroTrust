import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { confirmPasswordReset } from '../services/authService'
import { evaluatePasswordRules, isPasswordStrong } from '../utils/passwordPolicy'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const [token, setToken] = useState(() => searchParams.get('token') || '')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [completed, setCompleted] = useState(false)

  const rules = evaluatePasswordRules(newPassword)

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)

    if (!token.trim()) {
      setError('Enter the password reset token.')
      return
    }
    if (!isPasswordStrong(newPassword)) {
      setError('New password does not meet strength requirements.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await confirmPasswordReset({ token: token.trim(), newPassword })
      setCompleted(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.')
    } finally {
      setSubmitting(false)
    }
  }

  if (completed) {
    return (
      <div className="space-y-4 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-400/10 text-emerald-300">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-lg font-semibold text-ink">Password updated</h1>
          <p className="mt-1 text-xs leading-5 text-muted">
            Your password has been reset and existing sessions invalidated. Sign in with your new
            credentials.
          </p>
        </div>
        <Link
          to="/login"
          className="inline-flex w-full items-center justify-center rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-navy-950 hover:bg-cyan-300"
        >
          Return to sign in
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-ink">Set a new password</h1>
        <p className="mt-1 text-xs leading-5 text-faint">
          Provide your recovery token and choose a strong Argon2id-protected password.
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

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div>
          <label htmlFor="reset-token" className="block text-xs font-medium text-muted">
            Reset token
          </label>
          <div className="relative mt-1.5">
            <KeyRound
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              id="reset-token"
              type="text"
              required
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Paste recovery token"
              className="w-full rounded-lg border border-line bg-navy-950 py-2.5 pl-9 pr-3 font-mono text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reset-password" className="block text-xs font-medium text-muted">
            New password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              id="reset-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Choose new password"
              className="w-full rounded-lg border border-line bg-navy-950 py-2.5 pl-9 pr-10 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-faint hover:bg-navy-800 hover:text-ink"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <ul className="mt-2 space-y-1 rounded-lg border border-line/70 bg-navy-950/60 px-3 py-2">
            {rules.map((rule) => (
              <li key={rule.id} className="flex items-center gap-2 text-[11px]">
                {rule.passed ? (
                  <CheckCircle2 className="size-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                ) : (
                  <Circle className="size-3.5 shrink-0 text-faint/60" aria-hidden="true" />
                )}
                <span className={rule.passed ? 'text-emerald-200' : 'text-faint'}>{rule.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <label htmlFor="reset-confirm" className="block text-xs font-medium text-muted">
            Confirm new password
          </label>
          <input
            id="reset-confirm"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Re-enter new password"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2.5 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-navy-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Updating password…
            </>
          ) : (
            'Reset password'
          )}
        </button>
      </form>

      <div className="border-t border-line pt-4 text-center text-xs text-faint">
        <Link to="/login" className="font-medium text-cyan-300 hover:text-cyan-200">
          Back to sign in
        </Link>
      </div>
    </div>
  )
}
