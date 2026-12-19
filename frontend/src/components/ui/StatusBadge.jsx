import { cx } from '../../utils/cx'

const labels = {
  ALLOW: 'ALLOW',
  DENY: 'DENY',
  STEP_UP: 'STEP-UP',
}

const styles = {
  ALLOW: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  DENY: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  STEP_UP: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Trusted: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Pending: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Untrusted: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  Revoked: 'border-violet-400/30 bg-violet-400/10 text-violet-300',
  Low: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  Medium: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  High: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
  Critical: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  Open: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300',
  Investigating: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Contained: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
}

export default function StatusBadge({ value }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide',
        styles[value] ?? 'border-line bg-navy-800 text-muted',
      )}
    >
      {labels[value] ?? value}
    </span>
  )
}
