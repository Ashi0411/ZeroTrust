import { Bell } from 'lucide-react'
import { useState } from 'react'
import { notifications } from '../../data/operator'
import { useDismiss } from '../../hooks/useDismiss'
import StatusBadge from '../ui/StatusBadge'

export default function NotificationMenu() {
  const [open, setOpen] = useState(false)
  const ref = useDismiss(open, () => setOpen(false))

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="relative flex size-10 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-navy-800 hover:text-ink"
        aria-label={`Notifications, ${notifications.length} unread`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      >
        <Bell className="size-[18px]" aria-hidden="true" />
        <span className="absolute right-2 top-2 size-1.5 rounded-full bg-cyan-400" />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 z-20 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-line bg-navy-900 shadow-2xl shadow-black/40"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            <p className="font-mono text-[11px] text-faint">{notifications.length} new</p>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {notifications.map((item) => (
              <li key={item.id} className="border-b border-line/80 px-4 py-3 last:border-b-0">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm text-ink">{item.title}</p>
                  <span className="shrink-0 font-mono text-[11px] text-faint">{item.time}</span>
                </div>
                <p className="mt-1 text-xs leading-5 text-muted">{item.detail}</p>
                <div className="mt-2">
                  <StatusBadge value={item.level} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
