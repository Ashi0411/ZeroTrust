import { Shield } from 'lucide-react'
import { Link } from 'react-router-dom'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

export default function ModulePlaceholderPage({
  title,
  description,
  apiPrefix,
  plannedPrompt,
  roles = [],
  actions = [],
}) {
  return (
    <div className="flex flex-col gap-4">
      <Panel
        title={title}
        description={description}
        action={<StatusBadge value={plannedPrompt || 'Foundation Ready'} />}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-400/10 text-cyan-300">
              <Shield className="size-5" aria-hidden="true" />
            </span>
            <div className="space-y-1.5 text-xs text-muted">
              <p>
                Route, RBAC guard, navigation link, and centralized Axios client are wired for this
                module.
              </p>
              {apiPrefix && (
                <p className="font-mono text-faint">
                  Target FastAPI prefix: <span className="text-cyan-300">{apiPrefix}</span>
                </p>
              )}
              {roles.length > 0 && (
                <p className="font-mono text-faint">
                  Authorized roles: <span className="text-ink">{roles.join(', ')}</span>
                </p>
              )}
            </div>
          </div>
          {actions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {actions.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="inline-flex rounded-lg border border-line bg-navy-850 px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-navy-800"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </Panel>
    </div>
  )
}
