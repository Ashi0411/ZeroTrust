import { Activity, Bell, LayoutDashboard, ScrollText } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { cx } from '../../utils/cx'

const links = [
  { to: '/monitoring', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/monitoring/events', label: 'Security Events', icon: Activity, end: false },
  { to: '/monitoring/alerts', label: 'Security Alerts', icon: Bell, end: false },
  { to: '/logs', label: 'Audit Logs (Read-Only)', icon: ScrollText, end: false },
]

export default function MonitoringSubNav() {
  return (
    <nav
      aria-label="Security monitoring sections"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-navy-900/90 p-1.5"
    >
      {links.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cx(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                isActive
                  ? 'bg-navy-700 text-ink shadow-sm'
                  : 'text-muted hover:bg-navy-850 hover:text-ink',
              )
            }
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {item.label}
          </NavLink>
        )
      })}
    </nav>
  )
}
