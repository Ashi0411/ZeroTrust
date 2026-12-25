import { Activity } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatUtcTimestamp } from '../../config/analyticsConfig'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

export default function RecentActivitiesFeed({ activities = [], className }) {
  return (
    <Panel
      className={className}
      title="Recent User Activities"
      description="Latest audited user resource actions ingested by UBA."
      action={
        <Link to="/behaviour" className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
          Open UBA
        </Link>
      }
    >
      {activities.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line px-4 py-8 text-center text-xs text-faint">
          <Activity className="size-5" aria-hidden="true" />
          No recent user activities recorded yet.
        </div>
      ) : (
        <ul className="divide-y divide-line/75">
          {activities.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-medium text-ink">{item.action}</span>
                  {item.resource_code && (
                    <span className="rounded border border-line bg-navy-950 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                      {item.resource_code}
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate font-mono text-[11px] text-faint">
                  {item.user?.email ?? item.user_id} · {formatUtcTimestamp(item.created_at)}
                </p>
              </div>
              <div className="shrink-0">
                <StatusBadge value={item.outcome} dot />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
