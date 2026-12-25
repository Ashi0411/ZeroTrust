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

export default function AccessDecisionChart({ decisions, className }) {
  const allow = decisions?.ALLOW ?? 0
  const stepUp = decisions?.STEP_UP_MFA ?? 0
  const deny = decisions?.DENY ?? 0
  const total = allow + stepUp + deny

  const data = [
    { key: 'ALLOW', name: 'ALLOW', count: allow, color: '#34d399' },
    { key: 'STEP_UP_MFA', name: 'STEP-UP MFA', count: stepUp, color: '#fbbf24' },
    { key: 'DENY', name: 'DENY', count: deny, color: '#fb7185' },
  ]

  return (
    <Panel
      className={className}
      title="Access Decision Breakdown"
      description="Zero Trust PDP outcomes across ALLOW, STEP_UP_MFA, and DENY."
      action={
        <Link to="/access-requests" className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
          View history
        </Link>
      }
    >
      {total === 0 ? (
        <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-line text-xs text-faint">
          No PDP access decisions recorded yet.
        </div>
      ) : (
        <div className="h-52 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="#22304c" vertical={false} />
              <XAxis
                dataKey="name"
                stroke="#8b9bb3"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke="#8b9bb3"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
              <Bar dataKey="count" name="Decisions" radius={[6, 6, 0, 0]} barSize={36} isAnimationActive={false}>
                {data.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} fillOpacity={0.85} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <ul className="mt-4 grid grid-cols-3 gap-2 border-t border-line/80 pt-3 text-xs">
        {data.map((item) => {
          const pct = total > 0 ? Math.round((item.count / total) * 100) : 0
          return (
            <li
              key={item.key}
              className="flex flex-col items-start gap-1 rounded-lg border border-line/70 bg-navy-950/60 px-2.5 py-2"
            >
              <StatusBadge value={item.key} dot />
              <span className="font-mono text-sm font-semibold text-ink">
                {item.count.toLocaleString('en-US')}
                <span className="ml-1 text-[11px] font-normal text-faint">{pct}%</span>
              </span>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
