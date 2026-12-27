import { AlertTriangle, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'

export default function LoginPage() {
  const { login, authError, isPreviewMode } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const redirectTo = location.state?.from?.pathname || '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [simulateMfa, setSimulateMfa] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)

    const cleanedEmail = email.trim().toLowerCase()
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setError('Enter a valid corporate email address.')
      return
    }
    if (!password) {
      setError('Enter your password.')
      return
    }

    setSubmitting(true)
    try {
      const result = await login({ email: cleanedEmail, password, simulateMfa })
      if (result.mfaRequired) {
        navigate('/mfa-verify', {
          replace: true,
          state: {
            mfaToken: result.mfaToken,
            email: cleanedEmail,
            from: redirectTo,
          },
        })
        return
      }

      notify({
        tone: 'success',
        title: 'Authenticated',
        message: `Signed in as ${result.user?.email || cleanedEmail}.`,
      })
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Check your credentials.')
    } finally {
      setSubmitting(false)
    }
  }

  const displayedError = error || authError

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-ink">Sign in to ZeroTrust</h1>
        <p className="mt-1 text-xs leading-5 text-faint">
          Every login verifies identity, device trust posture, and contextual risk before granting
          access.
        </p>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
          <span>{displayedError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="login-email" className="block text-xs font-medium text-muted">
            Work email
          </label>
          <div className="relative mt-1.5">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              id="login-email"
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

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="login-password" className="block text-xs font-medium text-muted">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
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
        </div>

        {isPreviewMode && (
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-navy-950/60 px-3 py-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={simulateMfa}
              onChange={(event) => setSimulateMfa(event.target.checked)}
              className="size-3.5 accent-cyan-400"
            />
            <span>Preview MFA OTP challenge step after login (mock mode)</span>
          </label>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Verifying credentials…
            </>
          ) : (
            <>
              <ShieldCheck className="size-4" aria-hidden="true" />
              Sign in
            </>
          )}
        </button>
      </form>

      <div className="border-t border-line pt-4 text-center text-xs text-faint">
        New employee at ABC Technologies?{' '}
        <Link to="/register" className="font-medium text-cyan-300 hover:text-cyan-200">
          Create an account
        </Link>
      </div>
    </div>
  )
}
