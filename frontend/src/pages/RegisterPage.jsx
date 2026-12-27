import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { registerEmployeeAccount } from '../services/authService'
import { evaluatePasswordRules, isPasswordStrong } from '../utils/passwordPolicy'

const DEPARTMENTS = ['HR', 'Finance', 'IT', 'Operations', 'Security', 'Engineering']

export default function RegisterPage() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [department, setDepartment] = useState('Operations')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [createdAccount, setCreatedAccount] = useState(null)

  const passwordRules = evaluatePasswordRules(password)

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.')
      return
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid corporate email address.')
      return
    }
    if (!isPasswordStrong(password)) {
      setError('Password does not meet all Zero Trust strength requirements.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const data = await registerEmployeeAccount({
        email: email.trim().toLowerCase(),
        password,
        fullName: fullName.trim(),
        department,
      })
      setCreatedAccount(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register account.')
    } finally {
      setSubmitting(false)
    }
  }

  if (createdAccount) {
    return (
      <div className="space-y-4 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-400/10 text-emerald-300">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-lg font-semibold text-ink">Employee account created</h1>
          <p className="mt-1.5 text-xs leading-5 text-muted">
            <span className="font-mono text-ink">{createdAccount.email}</span> has been registered
            with the least-privilege <span className="font-mono text-cyan-300">Employee</span> role.
          </p>
        </div>
        <p className="rounded-lg border border-line bg-navy-950/60 px-3 py-2 text-[11px] leading-4 text-faint">
          After signing in, enroll TOTP Multi-Factor Authentication and register your browser device
          for continuous Zero Trust verification.
        </p>
        <Link
          to="/login"
          className="inline-flex w-full items-center justify-center rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-navy-950 hover:bg-cyan-300"
        >
          Proceed to sign in
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-ink">Employee Self-Registration</h1>
        <p className="mt-1 text-xs leading-5 text-faint">
          Self-registered accounts start as <span className="font-mono text-muted">ACTIVE</span>{' '}
          with least-privilege <span className="font-mono text-muted">Employee</span> permissions.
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
          <label htmlFor="reg-name" className="block text-xs font-medium text-muted">
            Full name
          </label>
          <div className="relative mt-1.5">
            <User
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="e.g. Mira Chen"
              className="w-full rounded-lg border border-line bg-navy-950 py-2.5 pl-9 pr-3 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-xs font-medium text-muted">
            Work email
          </label>
          <div className="relative mt-1.5">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="mira.chen@abctech.com"
              className="w-full rounded-lg border border-line bg-navy-950 py-2.5 pl-9 pr-3 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-dept" className="block text-xs font-medium text-muted">
            Department
          </label>
          <div className="relative mt-1.5">
            <Building2
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <select
              id="reg-dept"
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
              className="w-full cursor-pointer rounded-lg border border-line bg-navy-950 py-2.5 pl-9 pr-3 text-sm text-ink focus:border-cyan-400 focus:outline-none"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-xs font-medium text-muted">
            Password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Create a strong password"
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
            {passwordRules.map((rule) => (
              <li
                key={rule.id}
                className="flex items-center gap-2 text-[11px]"
              >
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
          <label htmlFor="reg-confirm" className="block text-xs font-medium text-muted">
            Confirm password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <input
              id="reg-confirm"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter password"
              className="w-full rounded-lg border border-line bg-navy-950 py-2.5 pl-9 pr-10 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((value) => !value)}
              aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-faint hover:bg-navy-800 hover:text-ink"
            >
              {showConfirm ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Creating account…
            </>
          ) : (
            'Register employee account'
          )}
        </button>
      </form>

      <div className="border-t border-line pt-4 text-center text-xs text-faint">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-cyan-300 hover:text-cyan-200">
          Sign in
        </Link>
      </div>
    </div>
  )
}
