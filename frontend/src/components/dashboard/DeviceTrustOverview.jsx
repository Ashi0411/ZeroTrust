import { Link } from 'react-router-dom'
import { cx } from '../../utils/cx'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

const barTones = {
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  violet: 'bg-violet-400',
}

export default function DeviceTrustOverview({ summary, devices, className }) {
  return (
    <Panel
      className={className}
      title="Device Trust Overview"
      description="Inventory grouped by the current trust decision."
      action={
        <Link to="/devices" className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
          Manage devices
        </Link>
      }
    >
      <ul className="space-y-3.5">
        {summary.map((item) => (
          <li key={item.status}>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-muted">{item.status}</span>
              <span className="font-mono text-ink">{item.count.toLocaleString('en-US')}</span>
            </div>
            <div className="h-1.5 rounded-full bg-navy-800">
              <div
                className={cx('h-1.5 rounded-full', barTones[item.tone])}
                style={{ width: `${item.percent}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      <ul className="mt-5 divide-y divide-line border-t border-line">
        {devices.map((device) => (
          <li key={device.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate font-mono text-xs text-ink">{device.id}</p>
              <p className="truncate text-xs text-faint">
                {device.owner} · {device.platform}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <StatusBadge value={device.status} />
              <p className="mt-1 font-mono text-[11px] text-faint">Trust {device.trust}</p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
