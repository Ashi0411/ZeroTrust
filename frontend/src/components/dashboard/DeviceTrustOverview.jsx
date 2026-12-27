import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'
import ChartTooltip from './ChartTooltip'

export default function DeviceTrustOverview({ summary = [], devices = [], className }) {
  const total = summary.reduce((sum, item) => sum + (item.count ?? 0), 0)

  return (
    <Panel
      className={className}
      title="Device Trust Distribution"
      description="Authoritative backend endpoint trust inventory and watched endpoints."
      action={
        <Link to="/devices" className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
          Manage devices
        </Link>
      }
    >
      {total === 0 ? (
        <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-line text-xs text-faint">
          No devices registered yet.
        </div>
      ) : (
        <div className="h-44 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={summary}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid stroke="#22304c" horizontal={false} />
              <XAxis
                type="number"
                stroke="#8b9bb3"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={76}
                stroke="#b6c2d4"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
              <Bar dataKey="count" name="Devices" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
                {summary.map((entry) => (
                  <Cell key={entry.status} fill={entry.color || '#22d3ee'} fillOpacity={0.85} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-faint">
          Lowest-Trust / Watched Endpoints
        </p>
        {devices.length === 0 ? (
          <p className="py-2 text-xs text-faint">No watched devices flagged.</p>
        ) : (
          <ul className="divide-y divide-line/80">
            {devices.map((device) => (
              <li key={device.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs text-ink">{device.name}</p>
                  <p className="truncate text-[11px] text-faint">
                    {device.owner_email || 'Unknown owner'} · {device.os_family}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <StatusBadge value={device.trust_status} dot />
                  <p className="mt-0.5 font-mono text-[10px] text-faint">
                    Trust {device.trust_score}/100
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}
