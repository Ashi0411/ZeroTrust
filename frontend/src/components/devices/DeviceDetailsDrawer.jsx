import {
  Activity,
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  Laptop,
  Loader2,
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

function formatUtc(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })} UTC`
}

export default function DeviceDetailsDrawer({
  device,
  loadingDetail = false,
  canManage = false,
  disableEscape = false,
  onClose,
  onApprove,
  onUntrust,
  onRevoke,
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

  const DeviceIcon = deviceIcons[device.device_type] ?? MonitorSmartphone
  const posture = device.posture_snapshot ?? {}
  const checks = Array.isArray(posture.checks) ? posture.checks : []
  const history = Array.isArray(device.verification_history) ? device.verification_history : []

  const infoRows = [
    { label: 'Device ID', value: device.id, mono: true },
    { label: 'Client UUID (X-Device-Id)', value: device.client_device_uuid, mono: true },
    { label: 'Device Type', value: device.device_type },
    { label: 'OS Family', value: device.os_family },
    { label: 'OS Version', value: device.os_version || 'Observed via UA' },
    { label: 'Browser', value: device.browser || 'Unknown' },
    { label: 'Last IP Address', value: device.ip_address || '—', mono: true },
    { label: 'Network Zone', value: device.network_zone || '—' },
    { label: 'Registered', value: formatUtc(device.created_at), mono: true },
    { label: 'Last Seen', value: formatUtc(device.last_seen_at), mono: true },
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
                <h2
                  id="device-drawer-title"
                  className="truncate font-mono text-base font-semibold text-ink"
                >
                  {device.name}
                </h2>
                <StatusBadge value={device.trust_status} dot />
              </div>
              <p className="mt-1 truncate font-mono text-xs text-faint">
                {device.owner?.email || device.user_id}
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
                Authoritative Trust Score &amp; Status
              </p>
              <StatusBadge value={device.trust_status} dot />
            </div>
            <TrustScoreBar score={device.trust_score} size="md" showTier className="mt-3" />
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-faint">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="size-3.5" aria-hidden="true" />
                Registered {formatUtc(device.created_at)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" aria-hidden="true" />
                Seen {formatUtc(device.last_seen_at)}
              </span>
            </div>
          </section>

          {/* Owner */}
          {device.owner && (
            <section>
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
                <User className="size-3.5 text-cyan-300" aria-hidden="true" />
                Assigned User
              </h3>
              <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-ink">{device.owner.full_name}</p>
                    <p className="mt-0.5 font-mono text-xs text-cyan-300">{device.owner.email}</p>
                  </div>
                  {device.owner.department && (
                    <span className="rounded-md border border-line bg-navy-850 px-2 py-0.5 text-[11px] text-muted">
                      {device.owner.department}
                    </span>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Observed web/HTTP metadata */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              Observed Browser &amp; Device Metadata
            </h3>
            <dl className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50 px-4">
              {infoRows.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4 py-2.5 text-xs">
                  <dt className="shrink-0 text-faint">{row.label}</dt>
                  <dd className={cx('break-all text-right text-ink', row.mono && 'font-mono')}>
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Simulated security posture */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-faint">
                Endpoint Posture Snapshot
              </h3>
              {(device.is_simulated_posture || posture.is_simulated) && (
                <span className="rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
                  is_simulated: true
                </span>
              )}
            </div>

            <div className="mt-2.5 rounded-xl border border-line bg-navy-950/50 p-4">
              <div className="flex items-start gap-2 rounded-lg border border-line/80 bg-navy-850/70 px-3 py-2 text-[11px] leading-4 text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <span>
                  {posture.disclaimer ||
                    'Web-only limitation: native OS security checks (disk encryption, OS patches, EDR, TPM, firewall) are server-side simulated indicators.'}
                </span>
              </div>

              {posture.summary && (
                <p className="mt-3 text-xs leading-5 text-muted">{posture.summary}</p>
              )}

              {checks.length > 0 && (
                <ul className="mt-3.5 divide-y divide-line/70 border-t border-line/70">
                  {checks.map((check) => {
                    const CheckMeta = checkIcons[check.status] ?? checkIcons.Warning
                    const CheckIcon = CheckMeta.icon
                    return (
                      <li
                        key={check.id || check.label}
                        className="flex items-start justify-between gap-3 py-2.5 last:pb-0"
                      >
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
              )}
            </div>
          </section>

          {/* Backend Verification History */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <Activity className="size-3.5 text-cyan-300" aria-hidden="true" />
              Trust Verification History
            </h3>
            {loadingDetail ? (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-line bg-navy-950/50 p-4 text-xs text-faint">
                <Loader2 className="size-4 animate-spin text-cyan-300" aria-hidden="true" />
                Loading verification records…
              </div>
            ) : history.length > 0 ? (
              <ul className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50">
                {history.map((entry) => (
                  <li key={entry.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs">
                        {entry.previous_status ? (
                          <>
                            <StatusBadge value={entry.previous_status} />
                            <span className="text-faint">→</span>
                          </>
                        ) : (
                          <span className="text-[11px] text-faint">Initial →</span>
                        )}
                        <StatusBadge value={entry.new_status} dot />
                      </div>
                      <span className="font-mono text-[10px] text-faint">
                        {formatUtc(entry.created_at)}
                      </span>
                    </div>
                    {entry.reason && (
                      <p className="mt-1.5 text-xs leading-5 text-muted">{entry.reason}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2.5 rounded-xl border border-line bg-navy-950/50 px-4 py-3 text-xs text-faint">
                No verification transitions recorded yet.
              </p>
            )}
          </section>
        </div>

        {canManage && (
          <footer className="border-t border-line bg-navy-950/70 px-5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-faint">Updates persisted to FastAPI &amp; audit logs</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={device.trust_status === 'TRUSTED'}
                  onClick={() => onApprove(device)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={device.trust_status === 'UNTRUSTED'}
                  onClick={() => onUntrust(device)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ShieldOff className="size-3.5" aria-hidden="true" />
                  Mark untrusted
                </button>
                <button
                  type="button"
                  disabled={device.trust_status === 'REVOKED'}
                  onClick={() => onRevoke(device)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Ban className="size-3.5" aria-hidden="true" />
                  Revoke
                </button>
              </div>
            </div>
          </footer>
        )}
      </aside>
    </div>
  )
}
