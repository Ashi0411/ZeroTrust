import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { navigation } from '../../config/navigation'
import { useAuth } from '../../hooks/useAuth'
import Panel from '../ui/Panel'

export default function QuickModuleNav() {
  const { hasAnyRole } = useAuth()

  const shortcuts = navigation.filter(
    (item) => item.to !== '/' && (!item.roles || hasAnyRole(...item.roles)),
  )

  return (
    <Panel
      title="Quick Module Navigation"
      description="Jump directly to Zero Trust controls available for your assigned role."
    >
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shortcuts.map((item) => {
          const Icon = item.icon
          return (
            <Link
              key={item.to}
              to={item.to}
              className="group flex items-start justify-between gap-3 rounded-xl border border-line bg-navy-950/60 p-3 transition-colors hover:border-cyan-400/40 hover:bg-navy-850"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-navy-900 text-cyan-300">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-ink">{item.label}</p>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-faint">{item.section}</p>
                </div>
              </div>
              <ArrowUpRight
                className="mt-0.5 size-3.5 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan-300"
                aria-hidden="true"
              />
            </Link>
          )
        })}
      </div>
    </Panel>
  )
}
