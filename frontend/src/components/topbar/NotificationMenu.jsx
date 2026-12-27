import { ArrowUpRight, Bell, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatMonitoringTimestamp } from '../../config/monitoringConfig'
import { useAuth } from '../../hooks/useAuth'
import { useDismiss } from '../../hooks/useDismiss'
import { listSecurityAlerts } from '../../services/securityService'
import StatusBadge from '../ui/StatusBadge'

/**
 * Live Security Alert notification menu wired to `GET /api/security/alerts?status=OPEN`
 * for SOC roles (Admin / Security Analyst). Never renders static mock notifications.
 */
export default function NotificationMenu() {
  const { isAuthenticated, hasAnyRole } = useAuth()
  const canViewAlerts = isAuthenticated && hasAnyRole('Admin', 'Security Analyst')

  const [open, setOpen] = useState(false)
  const [alerts, setAlerts] = useState([])
  const [totalOpen, setTotalOpen] = useState(0)
  const [loading, setLoading] = useState(false)
  const ref = useDismiss(open, () => setOpen(false))

  useEffect(() => {
    if (!canViewAlerts) return undefined
    let active = true
    listSecurityAlerts({ status: 'OPEN', page: 1, pageSize: 6 })
      .then((data) => {
        if (!active) return
        setAlerts(data.items ?? [])
        setTotalOpen(data.total ?? 0)
      })
      .catch(() => {
        if (!active) return
        setAlerts([])
        setTotalOpen(0)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [canViewAlerts, open])

  function handleToggle() {
    if (!open && canViewAlerts) {
      setLoading(true)
    }
    setOpen((value) => !value)
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="relative flex size-10 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-navy-800 hover:text-ink"
        aria-label={`Security alerts, ${totalOpen} open`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={handleToggle}
      >
        <Bell className="size-[18px]" aria-hidden="true" />
        {totalOpen > 0 && (
          <span className="absolute right-2 top-2 size-1.5 rounded-full bg-rose-400" />
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Open security alerts"
          className="absolute right-0 z-20 mt-2 w-[min(23rem,calc(100vw-2rem))] rounded-xl border border-line bg-navy-900 shadow-2xl shadow-black/40"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Security Alerts</p>
            <p className="font-mono text-[11px] text-faint">
              {canViewAlerts ? `${totalOpen} open` : 'SOC view only'}
            </p>
          </div>

          {!canViewAlerts ? (
            <p className="px-4 py-6 text-center text-xs text-faint">
              Open security alerts are restricted to Admin and Security Analyst roles.
            </p>
          ) : loading && alerts.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-faint">Loading live alerts…</p>
          ) : alerts.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 px-4 py-6 text-center text-xs text-faint">
              <ShieldCheck className="size-5 text-emerald-300" aria-hidden="true" />
              No open security alerts.
            </div>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {alerts.map((item) => (
                <li key={item.id} className="border-b border-line/80 px-4 py-3 last:border-b-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-ink">{item.title}</p>
                    <StatusBadge value={item.severity} dot />
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">
                    {item.description}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <StatusBadge value={item.source} />
                    <span className="font-mono text-[10px] text-faint">
                      {formatMonitoringTimestamp(item.created_at)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {canViewAlerts && (
            <div className="border-t border-line px-4 py-2.5 text-right">
              <Link
                to="/monitoring/alerts"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
              >
                Open Security Alerts
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
