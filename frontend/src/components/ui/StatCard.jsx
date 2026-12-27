import {
  Activity,
  AlertTriangle,
  Ban,
  Clock,
  Gauge,
  MonitorSmartphone,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { cx } from '../../utils/cx'

const icons = {
  users: Users,
  devices: MonitorSmartphone,
  sessions: Radio,
  risk: ShieldAlert,
  trusted: ShieldCheck,
  unverified: Clock,
  blocked: Ban,
  assessments: Activity,
  warning: AlertTriangle,
  gauge: Gauge,
}

const iconTones = {
  cyan: 'bg-cyan-400/10 text-cyan-300',
  violet: 'bg-violet-400/10 text-violet-300',
  emerald: 'bg-emerald-400/10 text-emerald-300',
  amber: 'bg-amber-400/10 text-amber-300',
  rose: 'bg-rose-400/10 text-rose-300',
}

const accents = {
  cyan: 'bg-cyan-400',
  violet: 'bg-violet-400',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
}

export default function StatCard({ metric, active = false, onClick }) {
  const Icon = icons[metric.icon] ?? Users
  const interactive = typeof onClick === 'function'
  const Tag = interactive ? 'button' : 'article'

  return (
    <Tag
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={interactive ? active : undefined}
      className={cx(
        'relative overflow-hidden rounded-xl border bg-navy-900 p-5 text-left transition-colors',
        interactive && 'w-full cursor-pointer',
        active
          ? 'border-cyan-400/60 bg-navy-850 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.18)]'
          : 'border-line hover:border-line-strong',
      )}
    >
      <span className={cx('absolute inset-y-0 left-0 w-0.5', accents[metric.tone])} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">{metric.label}</p>
        <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-lg', iconTones[metric.tone])}>
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-4 font-mono text-3xl font-medium tracking-tight text-ink">{metric.value}</p>
      <p className="mt-3 text-xs text-muted">{metric.detail}</p>
    </Tag>
  )
}
