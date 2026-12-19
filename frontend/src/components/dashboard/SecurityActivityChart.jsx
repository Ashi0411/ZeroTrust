import { useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Panel from '../ui/Panel'
import SegmentedControl from '../ui/SegmentedControl'
import ChartTooltip from './ChartTooltip'

const ranges = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
]

function formatVolume(value) {
  if (value >= 1000) {
    const compact = value / 1000
    return `${Number(compact.toFixed(1))}k`
  }
  return `${value}`
}

const series = [
  { key: 'authentications', name: 'Authentications', stroke: '#22d3ee' },
  { key: 'decisions', name: 'Access decisions', stroke: '#a78bfa' },
  { key: 'alerts', name: 'Alerts', stroke: '#fb7185' },
]

export default function SecurityActivityChart({ activity, className }) {
  const [range, setRange] = useState('7d')
  const data = activity[range] ?? []

  return (
    <Panel
      className={className}
      title="Security Activity"
      description="Authentications and decisions use the left axis. Alerts use the right axis."
      action={<SegmentedControl label="Activity window" value={range} options={ranges} onChange={setRange} />}
    >
      <div className="mb-4 flex flex-wrap gap-4">
        {series.map((item) => (
          <span key={item.key} className="flex items-center gap-2 text-xs text-muted">
            <span className="size-1.5 rounded-full" style={{ background: item.stroke }} />
            {item.name}
          </span>
        ))}
      </div>
      <div className="h-72 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="authFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="decisionFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.18} />
                <stop offset="100%" stopColor="#a78bfa" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#22304c" vertical={false} />
            <XAxis dataKey="label" stroke="#8b9bb3" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis
              yAxisId="volume"
              stroke="#8b9bb3"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              width={36}
              tickFormatter={formatVolume}
            />
            <YAxis
              yAxisId="alerts"
              orientation="right"
              stroke="#8b9bb3"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              width={28}
              allowDecimals={false}
            />
            <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
            <Area
              yAxisId="volume"
              type="monotone"
              dataKey="authentications"
              name="Authentications"
              stroke="#22d3ee"
              fill="url(#authFill)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Area
              yAxisId="volume"
              type="monotone"
              dataKey="decisions"
              name="Access decisions"
              stroke="#a78bfa"
              fill="url(#decisionFill)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Area
              yAxisId="alerts"
              type="monotone"
              dataKey="alerts"
              name="Alerts"
              stroke="#fb7185"
              fill="transparent"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  )
}
