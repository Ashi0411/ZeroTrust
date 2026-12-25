import { Info } from 'lucide-react'
import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ANOMALY_TYPES,
  TREND_WINDOWS,
  formatAnomalyType,
} from '../../config/analyticsConfig'
import { cx } from '../../utils/cx'
import ChartTooltip from '../dashboard/ChartTooltip'
import Panel from '../ui/Panel'
import SegmentedControl from '../ui/SegmentedControl'

function formatCompact(value) {
  if (value >= 1000) {
    return `${Number((value / 1000).toFixed(1))}k`
  }
  return `${value}`
}

export default function BehaviourAnalyticsSection({
  trends,
  trendWindow,
  onTrendWindowChange,
  loading,
  activeAnomalyType,
  onSelectAnomalyType,
}) {
  const { loginSeries, hourlySeries, activityCategories, patternCounts } = useMemo(() => {
    const backendTypeMap = new Map(
      (trends?.anomaly_type_counts ?? []).map((entry) => [entry.category, entry.count]),
    )
    const knownPatterns = ANOMALY_TYPES.map((type) => ({
      type,
      label: formatAnomalyType(type),
      count: backendTypeMap.get(type) ?? 0,
    }))
    // Include any additional backend-reported anomaly types not in the static list.
    for (const entry of trends?.anomaly_type_counts ?? []) {
      if (!ANOMALY_TYPES.includes(entry.category)) {
        knownPatterns.push({
          type: entry.category,
          label: formatAnomalyType(entry.category),
          count: entry.count,
        })
      }
    }

    return {
      loginSeries: trends?.login_trends ?? [],
      hourlySeries: trends?.hourly_activity ?? [],
      activityCategories: trends?.activity_categories ?? [],
      patternCounts: knownPatterns,
    }
  }, [trends])

  if (loading && !trends) {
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

  return (
    <div className="flex flex-col gap-4">
      {/* Row 1: Login & Anomaly Trends + Login Activity by Hour of Day */}
      <section aria-label="Login trends and hourly distribution" className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="Login & Anomaly Activity Trends"
          description="Authoritative backend login attempts (normal vs failed/unusual) and triggered anomalies."
          action={
            <SegmentedControl
              label="Analytics time window"
              value={trendWindow}
              options={TREND_WINDOWS}
              onChange={onTrendWindowChange}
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
              Failed / unusual logins
            </span>
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-violet-400" />
              Anomalies
            </span>
          </div>
          {loginSeries.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-line text-xs text-faint">
              No login telemetry recorded in this window yet.
            </div>
          ) : (
            <div className="h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={loginSeries} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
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
                    stroke="#8b9bb3"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    tickFormatter={formatCompact}
                  />
                  <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
                  <Area
                    type="monotone"
                    dataKey="normal_logins"
                    name="Normal logins"
                    stroke="#22d3ee"
                    fill="url(#ubaNormalLoginFill)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="unusual_logins"
                    name="Failed / unusual logins"
                    stroke="#fb7185"
                    fill="transparent"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="anomalies"
                    name="Anomalies"
                    stroke="#a78bfa"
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
          title="Login Activity by Hour of Day (UTC)"
          description="24-hour UTC distribution highlighting off-hours authentication clusters."
        >
          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-cyan-400" />
              Successful logins
            </span>
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-rose-400" />
              Failed / unusual logins
            </span>
          </div>
          {hourlySeries.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-line text-xs text-faint">
              No hourly login distribution available yet.
            </div>
          ) : (
            <div className="h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlySeries} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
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
                    name="Successful logins"
                    stackId="hourly"
                    fill="#22d3ee"
                    fillOpacity={0.75}
                    radius={[0, 0, 0, 0]}
                    barSize={14}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="unusual"
                    name="Failed / unusual logins"
                    stackId="hourly"
                    fill="#fb7185"
                    radius={[4, 4, 0, 0]}
                    barSize={14}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </section>

      {/* Row 2: Activity Categories + Deterministic Detection Patterns */}
      <section aria-label="User activity categories and detection patterns" className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="User Activity Categories"
          description="Live volume of monitored resource actions ingested into user_activities."
        >
          {activityCategories.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-line text-xs text-faint">
              No resource activities recorded in this window yet.
            </div>
          ) : (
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
                    allowDecimals={false}
                    tickFormatter={formatCompact}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={136}
                    stroke="#b6c2d4"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
                  <Bar
                    dataKey="count"
                    name="Recorded activities"
                    fill="#22d3ee"
                    fillOpacity={0.8}
                    radius={[0, 4, 4, 0]}
                    barSize={16}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel
          title="Rule-Based Detection Patterns"
          description="Click a pattern to filter the Anomaly Detection table."
          action={
            <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
              {trends?.detection_methodology ?? 'rule_based_uba_v1'}
            </span>
          }
        >
          <ul className="space-y-1.5">
            {patternCounts.map((pattern) => {
              const selected = activeAnomalyType === pattern.type
              return (
                <li key={pattern.type}>
                  <button
                    type="button"
                    onClick={() => onSelectAnomalyType(selected ? 'all' : pattern.type)}
                    className={cx(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                      selected
                        ? 'border-cyan-400/50 bg-navy-800 text-ink'
                        : 'border-line/70 bg-navy-950/60 text-muted hover:border-line-strong hover:text-ink',
                    )}
                  >
                    <span className="truncate font-medium">{pattern.label}</span>
                    <span className="shrink-0 rounded bg-navy-800 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                      {pattern.count}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-4 text-faint">
            <Info className="mt-0.5 size-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
            <span>
              Deterministic backend rules in PostgreSQL — no ML black-box claims.
            </span>
          </p>
        </Panel>
      </section>
    </div>
  )
}
