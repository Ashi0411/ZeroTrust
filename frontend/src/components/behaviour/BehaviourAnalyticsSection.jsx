import { Info } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ACTIVITY_TYPES } from '../../data/behaviourAnalytics'
import { cx } from '../../utils/cx'
import ChartTooltip from '../dashboard/ChartTooltip'
import Panel from '../ui/Panel'
import SegmentedControl from '../ui/SegmentedControl'

const loginWindowOptions = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
]

const anomalyWindowOptions = [
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
]

function formatCompact(value) {
  if (value >= 1000) {
    return `${Number((value / 1000).toFixed(1))}k`
  }
  return `${value}`
}

export default function BehaviourAnalyticsSection({
  anomalies,
  loginTrends,
  hourlyActivity,
  activityDistribution,
  activityCategories,
  anomalyTrends,
  loading,
  activeActivityType,
  onSelectActivityType,
}) {
  const [loginRange, setLoginRange] = useState('7d')
  const [anomalyRange, setAnomalyRange] = useState('7d')

  const { normalPct, distributionTotal, scenarioCounts } = useMemo(() => {
    const distTotal = activityDistribution.reduce((sum, item) => sum + item.value, 0)
    const normalItem = activityDistribution[0]?.value ?? 0
    const pct = distTotal > 0 ? ((normalItem / distTotal) * 100).toFixed(1) : '0.0'

    const counts = ACTIVITY_TYPES.map((type) => ({
      type,
      count: anomalies.filter((item) => item.activityType === type).length,
      criticalOrHigh: anomalies.filter(
        (item) =>
          item.activityType === type &&
          (item.severity === 'Critical' || item.severity === 'High'),
      ).length,
    }))

    return {
      normalPct: pct,
      distributionTotal: distTotal,
      scenarioCounts: counts,
    }
  }, [activityDistribution, anomalies])

  if (loading && anomalies.length === 0) {
    return (
      <section aria-label="Behaviour analytics loading" className="grid gap-4 xl:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`uba-chart-skeleton-${index}`}
            className="h-80 animate-pulse rounded-xl border border-line bg-navy-900 p-5"
          >
            <div className="h-4 w-48 rounded bg-navy-800" />
            <div className="mt-2 h-3 w-64 rounded bg-navy-800" />
            <div className="mt-6 h-56 rounded-lg bg-navy-850" />
          </div>
        ))}
      </section>
    )
  }

  const loginSeries = loginTrends?.[loginRange] ?? []
  const anomalySeries = anomalyTrends?.[anomalyRange] ?? []

  return (
    <div className="flex flex-col gap-4">
      {/* Row 1: User Login Activity Trends + Normal vs Unusual Distribution */}
      <section aria-label="Login trends and activity distribution" className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="User Login Activity Trends"
          description="Simulated normal baseline logins (left axis) vs flagged unusual logins (right axis)."
          action={
            <SegmentedControl
              label="Login activity window"
              value={loginRange}
              options={loginWindowOptions}
              onChange={setLoginRange}
            />
          }
        >
          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-cyan-400" />
              Normal logins
            </span>
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-rose-400" />
              Unusual logins
            </span>
            <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-faint">
              Simulated Telemetry
            </span>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={loginSeries} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="ubaNormalLoginFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#22304c" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#8b9bb3"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  yAxisId="normal"
                  stroke="#8b9bb3"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={36}
                  tickFormatter={formatCompact}
                />
                <YAxis
                  yAxisId="unusual"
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
                  yAxisId="normal"
                  type="monotone"
                  dataKey="normalLogins"
                  name="Normal logins"
                  stroke="#22d3ee"
                  fill="url(#ubaNormalLoginFill)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Area
                  yAxisId="unusual"
                  type="monotone"
                  dataKey="unusualLogins"
                  name="Unusual logins"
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

        <Panel
          title="Normal vs Unusual Activity"
          description="Share of simulated events matching established user baselines."
          action={
            <span className="rounded border border-line bg-navy-950 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-faint">
              Mock
            </span>
          }
        >
          <div className="relative mx-auto h-52 max-w-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={activityDistribution}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={78}
                  paddingAngle={2}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {activityDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-2xl font-medium text-ink">{normalPct}%</span>
              <span className="text-[10px] uppercase tracking-[0.14em] text-faint">Normal</span>
            </div>
          </div>

          <ul className="mt-3 space-y-2 border-t border-line/80 pt-3">
            {activityDistribution.map((item) => {
              const share =
                distributionTotal > 0 ? ((item.value / distributionTotal) * 100).toFixed(1) : '0.0'
              return (
                <li key={item.name} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 text-muted">
                    <span className="size-2 rounded-full" style={{ background: item.color }} />
                    {item.name}
                  </span>
                  <span className="font-mono text-ink">
                    {item.value.toLocaleString('en-US')}
                    <span className="ml-1.5 text-faint">{share}%</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </Panel>
      </section>

      {/* Row 2: Login Activity by Hour of Day + Anomaly Detection Trends Over Time */}
      <section aria-label="Hourly login profile and anomaly trends" className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="Login Activity by Hour of Day"
          description="24-hour UTC distribution highlighting off-hours unusual authentication clusters."
        >
          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-cyan-400" />
              Baseline logins
            </span>
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-rose-400" />
              Unusual logins
            </span>
          </div>
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyActivity} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="#22304c" vertical={false} />
                <XAxis
                  dataKey="hour"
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
                <Bar
                  dataKey="normal"
                  name="Baseline logins"
                  stackId="hourly"
                  fill="#22d3ee"
                  fillOpacity={0.75}
                  radius={[0, 0, 0, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="unusual"
                  name="Unusual logins"
                  stackId="hourly"
                  fill="#fb7185"
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Anomaly Detection Trends Over Time"
          description="Total simulated anomalies raised alongside High and Critical behaviour alerts."
          action={
            <SegmentedControl
              label="Anomaly trends window"
              value={anomalyRange}
              options={anomalyWindowOptions}
              onChange={setAnomalyRange}
            />
          }
        >
          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-violet-400" />
              Total anomalies
            </span>
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-rose-400" />
              High &amp; Critical alerts
            </span>
          </div>
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={anomalySeries} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="ubaTotalAnomalyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#a78bfa" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#22304c" vertical={false} />
                <XAxis
                  dataKey="label"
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
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total anomalies"
                  stroke="#a78bfa"
                  fill="url(#ubaTotalAnomalyFill)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="highCritical"
                  name="High & Critical alerts"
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
      </section>

      {/* Row 3: User Activity Categories + Simulated Detection Scenarios Breakdown */}
      <section aria-label="User activity categories and detection scenarios" className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="User Activity Categories"
          description="Simulated volume of monitored user events across enterprise resource domains."
        >
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={activityCategories}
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
                  tickFormatter={formatCompact}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={112}
                  stroke="#b6c2d4"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
                <Bar
                  dataKey="events"
                  name="Monitored events"
                  fill="#22d3ee"
                  fillOpacity={0.8}
                  radius={[0, 4, 4, 0]}
                  barSize={16}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Detection Scenarios"
          description="Click a scenario to filter anomalies by behaviour type."
          action={
            <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
              6 Patterns
            </span>
          }
        >
          <ul className="space-y-1.5">
            {scenarioCounts.map((scenario) => {
              const selected = activeActivityType === scenario.type
              return (
                <li key={scenario.type}>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectActivityType(selected ? 'all' : scenario.type)
                    }
                    className={cx(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                      selected
                        ? 'border-cyan-400/50 bg-navy-800 text-ink'
                        : 'border-line/70 bg-navy-950/60 text-muted hover:border-line-strong hover:text-ink',
                    )}
                  >
                    <span className="truncate font-medium">{scenario.type}</span>
                    <span className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                      {scenario.criticalOrHigh > 0 && (
                        <span className="text-rose-300">{scenario.criticalOrHigh} high+</span>
                      )}
                      <span className="rounded bg-navy-800 px-1.5 py-0.5 text-ink">
                        {scenario.count}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-4 text-faint">
            <Info className="mt-0.5 size-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
            <span>Simulated UEBA scenarios — no real ML model runs in the browser.</span>
          </p>
        </Panel>
      </section>
    </div>
  )
}
