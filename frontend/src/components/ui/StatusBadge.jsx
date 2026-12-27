import { cx } from '../../utils/cx'

const labels = {
  ALLOW: 'ALLOW',
  DENY: 'DENY',
  STEP_UP: 'STEP-UP MFA',
  STEP_UP_MFA: 'STEP-UP MFA',
  TRUSTED: 'Trusted',
  PENDING: 'Pending',
  UNTRUSTED: 'Unverified',
  REVOKED: 'Revoked',
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  SUSPENDED: 'Suspended',
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
  OPEN: 'Open',
  ACKNOWLEDGED: 'Acknowledged',
  RESOLVED: 'Resolved',
}

const styles = {
  ALLOW: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  DENY: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  STEP_UP: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  STEP_UP_MFA: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Trusted: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  TRUSTED: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Unverified: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  UNTRUSTED: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  Blocked: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  Active: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  ACTIVE: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Inactive: 'border-line bg-navy-800 text-muted',
  INACTIVE: 'border-line bg-navy-800 text-muted',
  Suspended: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  SUSPENDED: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  Pending: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  PENDING: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Untrusted: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  Revoked: 'border-violet-400/30 bg-violet-400/10 text-violet-300',
  REVOKED: 'border-violet-400/30 bg-violet-400/10 text-violet-300',
  Override: 'border-violet-400/35 bg-violet-400/10 text-violet-300',
  Required: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  'Not Required': 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Denied: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  Pass: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Warning: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Fail: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  Low: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  LOW: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Medium: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  MEDIUM: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  High: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  HIGH: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  Critical: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  CRITICAL: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  Open: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300',
  OPEN: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300',
  Acknowledged: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  ACKNOWLEDGED: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Investigating: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Reviewed: 'border-violet-400/30 bg-violet-400/10 text-violet-300',
  Resolved: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  RESOLVED: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Contained: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Success: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Failed: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  'MFA Challenge': 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  RISK: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  UBA: 'border-violet-400/30 bg-violet-400/10 text-violet-300',
  PDP: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300',
  AUTH: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
}

const dotStyles = {
  ALLOW: 'bg-emerald-400',
  STEP_UP: 'bg-amber-400',
  STEP_UP_MFA: 'bg-amber-400',
  DENY: 'bg-rose-400',
  Trusted: 'bg-emerald-400',
  TRUSTED: 'bg-emerald-400',
  Pending: 'bg-amber-400',
  PENDING: 'bg-amber-400',
  Unverified: 'bg-amber-400',
  UNTRUSTED: 'bg-rose-400',
  Blocked: 'bg-rose-400',
  Active: 'bg-emerald-400',
  ACTIVE: 'bg-emerald-400',
  INACTIVE: 'bg-muted',
  SUSPENDED: 'bg-rose-500',
  Revoked: 'bg-violet-400',
  REVOKED: 'bg-violet-400',
  Low: 'bg-emerald-400',
  LOW: 'bg-emerald-400',
  Medium: 'bg-amber-400',
  MEDIUM: 'bg-amber-400',
  High: 'bg-rose-400',
  HIGH: 'bg-rose-400',
  Critical: 'bg-rose-500',
  CRITICAL: 'bg-rose-500',
  Open: 'bg-cyan-400',
  OPEN: 'bg-cyan-400',
  Acknowledged: 'bg-amber-400',
  ACKNOWLEDGED: 'bg-amber-400',
  Investigating: 'bg-amber-400',
  Reviewed: 'bg-violet-400',
  Resolved: 'bg-emerald-400',
  RESOLVED: 'bg-emerald-400',
  Pass: 'bg-emerald-400',
  Warning: 'bg-amber-400',
  Fail: 'bg-rose-400',
}

export default function StatusBadge({ value, dot = false }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide',
        styles[value] ?? 'border-line bg-navy-800 text-muted',
      )}
    >
      {dot && (
        <span
          className={cx('size-1.5 shrink-0 rounded-full', dotStyles[value] ?? 'bg-muted')}
          aria-hidden="true"
        />
      )}
      {labels[value] ?? value}
    </span>
  )
}
