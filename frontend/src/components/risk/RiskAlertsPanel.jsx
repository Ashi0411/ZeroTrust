import { BellRing, CheckCircle2, Loader2 } from 'lucide-react'
import Panel from '../ui/Panel'
import SegmentedControl from '../ui/SegmentedControl'
import StatusBadge from '../ui/StatusBadge'

const alertStatusOptions = [
  { id: 'all', label: 'All' },
  { id: 'OPEN', label: 'Open' },
  { id: 'ACKNOWLEDGED', label: 'Acknowledged' },
  { id: 'RESOLVED', label: 'Resolved' },
]

function formatUtc(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })} UTC`
}

export default function RiskAlertsPanel({
  alerts,
  statusFilter,
  onStatusChange,
  acknowledgingId,
  onAcknowledge,
  onSelectAssessment,
}) {
  return (
    <Panel
      title="Risk-Scoped Security Alerts"
      description="High & Critical risk alerts from the unified `security_alerts` queue (`source='RISK'`)."
      action={
        <SegmentedControl
          label="Filter risk alerts by status"
          value={statusFilter}
          options={alertStatusOptions}
          onChange={onStatusChange}
        />
      }
    >
      {alerts.length === 0 ? (
        <div className="flex flex-col items-center py-6 text-center">
          <span className="flex size-10 items-center justify-center rounded-xl border border-line bg-navy-850 text-faint">
            <BellRing className="size-4" aria-hidden="true" />
          </span>
          <p className="mt-2.5 text-xs font-medium text-ink">No risk alerts in this filter</p>
          <p className="mt-1 text-[11px] text-faint">
            Alerts appear automatically when backend risk scores reach 70–100 (HIGH or CRITICAL).
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line/80">
          {alerts.map((alert) => {
            const canAck = alert.status === 'OPEN'
            const isBusy = acknowledgingId === alert.id
            return (
              <li
                key={alert.id}
                className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge value={alert.source} />
                    <StatusBadge value={alert.severity} dot />
                    <StatusBadge value={alert.status} dot />
                    <span className="font-mono text-[10px] text-faint">
                      {formatUtc(alert.created_at)}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-ink">{alert.title}</p>
                  <p className="text-xs leading-5 text-muted">{alert.description}</p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {alert.related_assessment_id && (
                    <button
                      type="button"
                      onClick={() => onSelectAssessment(alert.related_assessment_id)}
                      className="cursor-pointer rounded-lg border border-line bg-navy-950 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:border-line-strong"
                    >
                      Inspect assessment
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canAck || isBusy}
                    onClick={() => onAcknowledge(alert.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isBusy ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    )}
                    {alert.status === 'OPEN' ? 'Acknowledge' : alert.status}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
