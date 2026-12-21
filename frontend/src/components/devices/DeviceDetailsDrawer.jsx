import {
  Activity,
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  Laptop,
  Monitor,
  MonitorSmartphone,
  Server,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Tablet,
  User,
  X,
  XCircle,
} from 'lucide-react'
import { useEffect } from 'react'
import { cx } from '../../utils/cx'
import StatusBadge from '../ui/StatusBadge'
import TrustScoreBar from '../ui/TrustScoreBar'

const deviceIcons = {
  Laptop,
  Workstation: Monitor,
  Mobile: Smartphone,
  Tablet,
  Server,
}

const checkIcons = {
  Pass: { icon: CheckCircle2, className: 'text-emerald-300' },
  Warning: { icon: AlertTriangle, className: 'text-amber-300' },
  Fail: { icon: XCircle, className: 'text-rose-300' },
}

export default function DeviceDetailsDrawer({
  device,
  disableEscape = false,
  onClose,
  onApprove,
  onRevoke,
  onBlock,
}) {
  useEffect(() => {
    if (!device || disableEscape) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [device, disableEscape, onClose])

  if (!device) return null

  const DeviceIcon = deviceIcons[device.type] ?? MonitorSmartphone

  const infoRows = [
    { label: 'Device ID', value: device.id, mono: true },
    { label: 'Device Name', value: device.name, mono: true },
    { label: 'Device Type', value: device.type },
    { label: 'Operating System', value: device.os },
    { label: 'Browser', value: device.browser },
    { label: 'IP Address', value: device.ipAddress, mono: true },
    { label: 'Network Zone', value: device.networkZone },
    { label: 'Registration Date', value: device.registeredDisplay, mono: true },
    { label: 'Last Activity', value: `${device.lastActiveRelative} · ${device.lastActiveDisplay}` },
  ]

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-[1px]"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="device-drawer-title"
        className="flex h-full w-full max-w-xl flex-col border-l border-line bg-navy-900 shadow-2xl shadow-black/60"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-navy-850 text-cyan-300">
              <DeviceIcon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="device-drawer-title" className="truncate font-mono text-base font-semibold text-ink">
                  {device.name}
                </h2>
                <StatusBadge value={device.trustStatus} dot />
              </div>
              <p className="mt-1 truncate font-mono text-xs text-faint">
                {device.id} · {device.assignedUser.username}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close device details"
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-faint hover:bg-navy-800 hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="app-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Trust score & status summary */}
          <section className="rounded-xl border border-line bg-navy-950/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
                Trust Score &amp; Status
              </p>
              <StatusBadge value={device.trustStatus} dot />
            </div>
            <TrustScoreBar score={device.trustScore} size="md" showTier className="mt-3" />
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-faint">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="size-3.5" aria-hidden="true" />
                Registered {device.registeredDisplay}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" aria-hidden="true" />
                Active {device.lastActiveRelative}
              </span>
            </div>
          </section>

          {/* Assigned user */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <User className="size-3.5 text-cyan-300" aria-hidden="true" />
              Assigned User
            </h3>
            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ink">{device.assignedUser.fullName}</p>
                  <p className="mt-0.5 font-mono text-xs text-cyan-300">{device.assignedUser.username}</p>
                </div>
                <span className="rounded-md border border-line bg-navy-850 px-2 py-0.5 text-[11px] text-muted">
                  {device.assignedUser.department}
                </span>
              </div>
              <p className="mt-2 font-mono text-xs text-faint">{device.assignedUser.email}</p>
            </div>
          </section>

          {/* Device information */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              Device Information
            </h3>
            <dl className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50 px-4">
              {infoRows.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4 py-2.5 text-xs">
                  <dt className="shrink-0 text-faint">{row.label}</dt>
                  <dd className={cx('text-right text-ink', row.mono && 'font-mono')}>{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Simulated security posture */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
                Simulated Security Posture
              </h3>
              <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                Simulated · Mock Data
              </span>
            </div>

            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <div className="flex items-start gap-2 rounded-lg border border-line/80 bg-navy-850/70 px-3 py-2 text-[11px] leading-4 text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                <span>
                  Posture signals below are simulated frontend mock data for interface preview. No
                  live endpoint scanning or device enforcement is active.
                </span>
              </div>

              <p className="mt-3 text-xs leading-5 text-muted">{device.simulatedPosture.summary}</p>
              <p className="mt-1 font-mono text-[11px] text-faint">
                Last simulated evaluation: {device.simulatedPosture.evaluatedAt}
              </p>

              <ul className="mt-3.5 divide-y divide-line/70 border-t border-line/70">
                {device.simulatedPosture.checks.map((check) => {
                  const CheckMeta = checkIcons[check.status] ?? checkIcons.Warning
                  const CheckIcon = CheckMeta.icon
                  return (
                    <li key={check.id} className="flex items-start justify-between gap-3 py-2.5 last:pb-0">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <CheckIcon
                          className={cx('mt-0.5 size-4 shrink-0', CheckMeta.className)}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink">{check.label}</p>
                          <p className="mt-0.5 text-[11px] text-faint">{check.detail}</p>
                        </div>
                      </div>
                      <div className="shrink-0">
                        <StatusBadge value={check.status} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>

          {/* Recent device activity */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <Activity className="size-3.5 text-cyan-300" aria-hidden="true" />
              Recent Device Activity
            </h3>
            <ul className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50">
              {device.recentActivity.map((entry) => (
                <li key={entry.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-medium text-ink">{entry.action}</p>
                    <StatusBadge value={entry.outcome} />
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted">{entry.detail}</p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-faint">
                    <span>{entry.resource}</span>
                    <span>{entry.timestamp}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <footer className="border-t border-line bg-navy-950/70 px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-faint">Actions update mock state only</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={device.trustStatus === 'Trusted'}
                onClick={() => onApprove(device)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Approve
              </button>
              <button
                type="button"
                disabled={device.trustStatus !== 'Trusted'}
                onClick={() => onRevoke(device)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ShieldOff className="size-3.5" aria-hidden="true" />
                Revoke trust
              </button>
              <button
                type="button"
                disabled={device.trustStatus === 'Blocked'}
                onClick={() => onBlock(device)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Ban className="size-3.5" aria-hidden="true" />
                Block
              </button>
            </div>
          </div>
        </footer>
      </aside>
    </div>
  )
}
