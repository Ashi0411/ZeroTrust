import { AlertTriangle, Inbox, Loader2, Lock, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cx } from '../../utils/cx'

export function LoadingState({ title = 'Loading…', description, className }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        'flex flex-col items-center justify-center rounded-xl border border-line bg-navy-900 px-6 py-10 text-center',
        className,
      )}
    >
      <Loader2 className="size-6 animate-spin text-cyan-300" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-md text-xs text-faint">{description}</p>}
    </div>
  )
}

export function EmptyState({
  icon: Icon = Inbox,
  title = 'No records found',
  description = 'There are no items matching the current view.',
  action,
  className,
}) {
  return (
    <div
      className={cx(
        'mx-auto flex max-w-md flex-col items-center justify-center rounded-xl border border-line bg-navy-900 px-6 py-10 text-center',
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-ink">{title}</p>
      <p className="mt-1 text-xs leading-5 text-faint">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({
  title = 'Unable to load data',
  message = 'An unexpected error occurred while communicating with the ZeroTrust API.',
  onRetry,
  className,
}) {
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col items-start justify-between gap-4 rounded-xl border border-rose-500/35 bg-navy-900 p-5 sm:flex-row sm:items-center',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/15 text-rose-300">
          <AlertTriangle className="size-[18px]" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold text-ink">{title}</p>
          <p className="mt-1 text-xs leading-5 text-muted">{message}</p>
        </div>
      </div>
      {typeof onRetry === 'function' && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-ink hover:border-line-strong hover:bg-navy-800"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  )
}

export function AccessDeniedState({
  title = 'Access Restricted',
  description = 'Your assigned Zero Trust role does not permit viewing this page.',
  requiredRoles = [],
}) {
  return (
    <div className="mx-auto my-8 max-w-lg rounded-xl border border-rose-500/30 bg-navy-900 px-6 py-10 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-300">
        <Lock className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-rose-300">
        403 Forbidden
      </p>
      <h2 className="mt-2 text-lg font-semibold text-ink">{title}</h2>
      <p className="mt-2 text-sm text-muted">{description}</p>
      {requiredRoles.length > 0 && (
        <p className="mt-3 font-mono text-xs text-faint">
          Required role: {requiredRoles.join(' · ')}
        </p>
      )}
      <Link
        to="/"
        className="mt-6 inline-flex rounded-lg border border-line bg-navy-800 px-4 py-2 text-sm font-medium text-ink hover:border-line-strong"
      >
        Return to dashboard
      </Link>
    </div>
  )
}
