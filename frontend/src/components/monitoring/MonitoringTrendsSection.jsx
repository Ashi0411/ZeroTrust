import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ALERT_SOURCES,
  MONITORING_WINDOWS,
  SOURCE_COLORS,
  SOURCE_LABELS,
} from '../../config/monitoringConfig'
import ChartTooltip from '../dashboard/ChartTooltip'
import Panel from '../ui/Panel'
import SegmentedControl from '../ui/SegmentedControl'

export default function MonitoringTrendsSection({ stats, loading }) {
  const [windowKey, setWindowKey] = useState('7d')

  const { activitySeries, sourceBreakdown } = useMemo(() => {
    const series = stats?.activity?.[windowKey] ?? []
    const bySourceMap = new Map(
      (stats?.alerts_by_source ?? []).map((entry) => [entry.source, entry.count]),
    )
    const sources = ALERT_SOURCES.map((src) => ({
      source: src,
      label: SOURCE_LABELS[src] ?? src,
      count: bySourceMap.get(src) ?? 0,
      color: SOURCE_COLORS[src] ?? '#22d3ee',
    }))
    return { activitySeries: series, sourceBreakdown: sources }
  }, [stats, windowKey])

  if (loading && !stats) {
    return (
      <section aria-label="Security trends loading" className="grid gap-4 xl:grid-cols-3">
        <div className="h-80 animate-pulse rounded-xl border border-line bg-navy-900 p-5 xl:col-span-2" />
        <div className="h-80 animate-pulse rounded-xl border border-line bg-navy-900 p-5" />
      </section>
    )
  }

  return (
    <section aria-label="Security monitoring trend charts" className="grid gap-4 xl:grid-cols-3">
      <Panel
        className="xl:col-span-2"
        title="Security Events, Decisions & Alert Trends"
        description="Live authentication volume, PDP access decisions, and emitted security alerts."
        action={
          <SegmentedControl
            label="Security trend window"
            value={windowKey}
            options={MONITORING_WINDOWS}
            onChange={setWindowKey}
          />
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
          <span className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-cyan-400" />
            Authentications
          </span>
          <span className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-violet-400" />
            PDP Decisions &amp; Events
          </span>
          <span className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-rose-400" />
            Security Alerts
          </span>
        </div>

        {activitySeries.length === 0 ? (
          <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-line text-xs text-faint">
            No monitoring telemetry recorded in this window yet.
          </div>
        ) : (
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activitySeries} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="secMonAuthFill" x1="0" y1="0" x2="0" y2="1">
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
                  stroke="#8b9bb3"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
                <Area
                  type="monotone"
                  dataKey="authentications"
                  name="Authentications"
                  stroke="#22d3ee"
                  fill="url(#secMonAuthFill)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="decisions"
                  name="PDP Decisions & Events"
                  stroke="#a78bfa"
                  fill="transparent"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="alerts"
                  name="Security Alerts"
                  stroke="#fb7185"
                  fill="transparent"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <Panel
        title="Unified Alerts by Source"
        description="Distribution across RISK, UBA, PDP, and AUTH pipelines."
        action={
          <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            security_alerts
          </span>
        }
      >
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={sourceBreakdown}
              layout="vertical"
              margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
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
                width={118}
                stroke="#b6c2d4"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
              <Bar
                dataKey="count"
                name="Alerts"
                radius={[0, 4, 4, 0]}
                barSize={18}
                isAnimationActive={false}
              >
                {sourceBreakdown.map((entry) => (
                  <Cell key={entry.source} fill={entry.color} fillOpacity={0.85} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </section>
  )
}
