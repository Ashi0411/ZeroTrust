import { Building2, History, SlidersHorizontal } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { cx } from '../../utils/cx'

export default function AccessSubNav() {
  const { hasAnyRole } = useAuth()
  const canViewPolicies = hasAnyRole('Admin', 'Security Analyst')

  const links = [
    { to: '/resources', label: 'Protected Resources', icon: Building2 },
    { to: '/access-requests', label: 'Access Request History', icon: History },
    ...(canViewPolicies
      ? [{ to: '/policies', label: 'Dynamic Access Policies', icon: SlidersHorizontal }]
      : []),
  ]

  return (
    <nav
      aria-label="Zero Trust access sections"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-navy-900/90 p-1.5"
    >
      {links.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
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
