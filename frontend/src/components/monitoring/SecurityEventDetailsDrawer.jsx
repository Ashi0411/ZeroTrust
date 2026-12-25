import { ArrowUpRight, Clock, ShieldAlert, User, X } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  formatEventTypeLabel,
  formatMonitoringTimestamp,
} from '../../config/monitoringConfig'
import StatusBadge from '../ui/StatusBadge'

function formatDetailValue(value) {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export default function SecurityEventDetailsDrawer({
  event,
  loading = false,
  onClose,
}) {
  useEffect(() => {
    if (!event) return undefined
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [event, onClose])

  if (!event) return null

  const detailEntries = Object.entries(event.details ?? {})

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-[1px]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-drawer-title"
        className="flex h-full w-full max-w-xl flex-col border-l border-line bg-navy-900 shadow-2xl shadow-black/60"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="event-drawer-title" className="font-mono text-base font-semibold text-ink">
                {event.id.slice(0, 8)}
              </h2>
              <StatusBadge value={event.severity} dot />
              {event.decision && <StatusBadge value={event.decision} dot />}
            </div>
            <p className="mt-1 truncate font-mono text-xs text-faint">
              {formatEventTypeLabel(event.event_type)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security event details"
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-faint hover:bg-navy-800 hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="app-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {loading && (
            <p className="font-mono text-xs text-faint">Refreshing event details from backend…</p>
          )}

          {/* Summary & Timestamp */}
          <section className="rounded-xl border border-line bg-navy-950/60 p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">
              Event Summary
            </p>
            <p className="mt-2 text-sm leading-6 text-ink">{event.summary}</p>
            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-line/70 pt-2.5 font-mono text-[11px] text-faint">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden="true" />
                {formatMonitoringTimestamp(event.created_at)}
              </span>
              <span>Type: {event.event_type}</span>
            </div>
          </section>

          {/* Linked Entities */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <User className="size-3.5 text-cyan-300" aria-hidden="true" />
              Linked Zero Trust Entities
            </h3>
            <dl className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50 px-4 text-xs">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-faint">User</dt>
                <dd className="text-right font-mono text-ink">
                  {event.user ? (
                    <Link
                      to={`/behaviour/users/${event.user.id}`}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 hover:underline"
                    >
                      {event.user.email}
                      <ArrowUpRight className="size-3" aria-hidden="true" />
                    </Link>
                  ) : (
                    event.user_id || 'System / Unassociated'
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-faint">PDP Decision</dt>
                <dd>
                  {event.decision ? (
                    <StatusBadge value={event.decision} dot />
                  ) : (
                    <span className="font-mono text-faint">N/A (Non-PDP event)</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-faint">Device ID</dt>
                <dd className="font-mono text-[11px] text-muted">{event.device_id || '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-faint">Resource ID</dt>
                <dd className="font-mono text-[11px] text-muted">{event.resource_id || '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-faint">Full Event UUID</dt>
                <dd className="font-mono text-[11px] text-muted">{event.id}</dd>
              </div>
            </dl>
          </section>

          {/* Structured Details Metadata */}
          <section>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-faint">
              <ShieldAlert className="size-3.5 text-cyan-300" aria-hidden="true" />
              Structured Event Details
            </h3>
            {detailEntries.length === 0 ? (
              <p className="mt-2.5 rounded-xl border border-line bg-navy-950/50 px-4 py-3 text-xs text-faint">
                No additional metadata attached to this security event.
              </p>
            ) : (
              <dl className="mt-2.5 divide-y divide-line/70 rounded-xl border border-line bg-navy-950/50 px-4 text-xs">
                {detailEntries.map(([key, value]) => (
                  <div key={key} className="flex items-start justify-between gap-4 py-2.5">
                    <dt className="shrink-0 font-mono text-[11px] text-faint">{key}</dt>
                    <dd className="break-all text-right font-mono text-[11px] text-ink">
                      {formatDetailValue(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        </div>

        <footer className="flex items-center justify-between border-t border-line bg-navy-950/70 px-5 py-3.5">
          <span className="font-mono text-[11px] text-faint">GET /api/security/events/{event.id.slice(0, 8)}</span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink"
          >
            Close
          </button>
        </footer>
      </aside>
    </div>
  )
}
