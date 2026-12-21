import { Info, ShieldAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { PROTOTYPE_RISK_FACTORS, RISK_BANDS } from '../../data/riskAssessments'
import ChartTooltip from '../dashboard/ChartTooltip'
import RiskDistributionChart from '../dashboard/RiskDistributionChart'
import Panel from '../ui/Panel'
import SegmentedControl from '../ui/SegmentedControl'
import StatusBadge from '../ui/StatusBadge'

const trendWindows = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
]

const decisionPalette = [
  { key: 'ALLOW', label: 'ALLOW', color: '#34d399', barClass: 'bg-emerald-400', note: 'Passed mandatory & risk gates' },
  { key: 'STEP_UP_MFA', label: 'STEP-UP MFA', color: '#fbbf24', barClass: 'bg-amber-400', note: 'Requires MFA + re-evaluation' },
  { key: 'DENY', label: 'DENY', color: '#fb7185', barClass: 'bg-rose-400', note: 'High risk or mandatory override' },
]

export default function RiskAnalyticsSection({
  assessments,
  trends,
  factorCatalog = PROTOTYPE_RISK_FACTORS,
  loading,
}) {
  const [trendRange, setTrendRange] = useState('7d')

  const { distribution, averageRisk, factorFrequency, decisionSummary, overrideCount } = useMemo(() => {
    const total = assessments.length
    const avg =
      total > 0
        ? Math.round(assessments.reduce((sum, item) => sum + item.riskScore, 0) / total)
        : 0

    const dist = RISK_BANDS.map((band) => ({
      name: `${band.level} (${band.range})`,
      value: assessments.filter((item) => item.riskLevel === band.level).length,
      color: band.color,
    }))

    const countsByFactor = new Map()
    for (const assessment of assessments) {
      for (const factor of assessment.factors ?? []) {
        countsByFactor.set(factor.id, (countsByFactor.get(factor.id) ?? 0) + 1)
      }
    }

    const factorData = factorCatalog
      .map((factor) => ({
        id: factor.id,
        name: factor.label,
        shortName:
          factor.label === 'Five or more failed login attempts'
            ? '5+ failed logins'
            : factor.label,
        weight: factor.weight,
        count: countsByFactor.get(factor.id) ?? 0,
      }))
      .sort((a, b) => b.count - a.count || b.weight - a.weight)

    const decisions = decisionPalette.map((entry) => {
      const count = assessments.filter((item) => item.decision === entry.key).length
      const percent = total > 0 ? Math.round((count / total) * 100) : 0
      return { ...entry, count, percent }
    })

    const overrides = assessments.filter((item) => item.policyOverride).length

    return {
      distribution: dist,
      averageRisk: avg,
      factorFrequency: factorData,
      decisionSummary: decisions,
      overrideCount: overrides,
    }
  }, [assessments, factorCatalog])

  if (loading && assessments.length === 0) {
    return (
      <section aria-label="Risk analytics loading" className="grid gap-4 xl:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`chart-skeleton-${index}`}
            className="h-80 animate-pulse rounded-xl border border-line bg-navy-900 p-5"
          >
            <div className="h-4 w-44 rounded bg-navy-800" />
            <div className="mt-2 h-3 w-64 rounded bg-navy-800" />
            <div className="mt-6 h-56 rounded-lg bg-navy-850" />
          </div>
        ))}
      </section>
    )
  }

  const trendData = trends?.[trendRange] ?? []

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Risk trend and distribution analytics" className="grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Risk Score Trend"
          description="Average contextual risk score (left axis, 0–100) and high-risk requests (right axis)."
          action={
            <SegmentedControl
              label="Risk trend window"
              value={trendRange}
              options={trendWindows}
              onChange={setTrendRange}
            />
          }
        >
          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-cyan-400" />
              Avg risk score
            </span>
            <span className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-rose-400" />
              High-risk requests
            </span>
            <span className="ml-auto font-mono text-[11px] text-faint">
              Bands: 30 Medium · 70 High
            </span>
          </div>

          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="riskScoreFill" x1="0" y1="0" x2="0" y2="1">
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
                  yAxisId="score"
                  domain={[0, 100]}
                  stroke="#8b9bb3"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={32}
                />
                <YAxis
                  yAxisId="highCount"
                  orientation="right"
                  stroke="#8b9bb3"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={28}
                  allowDecimals={false}
                />
                <ReferenceLine
                  yAxisId="score"
                  y={30}
                  stroke="#fbbf24"
                  strokeOpacity={0.35}
                  strokeDasharray="4 4"
                />
                <ReferenceLine
                  yAxisId="score"
                  y={70}
                  stroke="#fb7185"
                  strokeOpacity={0.4}
                  strokeDasharray="4 4"
                />
                <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
                <Area
                  yAxisId="score"
                  type="monotone"
                  dataKey="avgScore"
                  name="Avg risk score"
                  stroke="#22d3ee"
                  fill="url(#riskScoreFill)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Area
                  yAxisId="highCount"
                  type="monotone"
                  dataKey="highRiskCount"
                  name="High-risk requests"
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

        <RiskDistributionChart
          title="Risk Distribution"
          description="Mock assessments grouped by prototype classification bands."
          distribution={distribution}
          averageRisk={averageRisk}
          action={
            <span className="rounded border border-line bg-navy-950 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-faint">
              0–100 Scale
            </span>
          }
        />
      </section>

      <section aria-label="Risk factor frequency and decision analytics" className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="Risk Factor Frequency"
          description="How often each illustrative prototype factor triggered across assessments."
          action={
            <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
              Illustrative Weights
            </span>
          }
        >
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={factorFrequency}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid stroke="#22304c" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  stroke="#8b9bb3"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="shortName"
                  width={132}
                  stroke="#b6c2d4"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
                <Bar
                  dataKey="count"
                  name="Triggered assessments"
                  fill="#a78bfa"
                  radius={[0, 4, 4, 0]}
                  barSize={16}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line/80 pt-3">
            {factorCatalog.map((factor) => (
              <span
                key={factor.id}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-navy-950 px-2 py-1 text-[11px] text-muted"
              >
                <span>{factor.label}</span>
                <span className="font-mono text-cyan-300">+{factor.weight}</span>
              </span>
            ))}
          </div>
          <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-4 text-faint">
            <Info className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>
              Prototype weights shown above are illustrative only and are not production-calibrated.
            </span>
          </p>
        </Panel>

        <Panel
          title="Access Decision Distribution"
          description="Outcomes issued across evaluated requests, including mandatory policy overrides."
          action={
            <span className="rounded border border-violet-400/35 bg-violet-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-violet-300">
              {overrideCount} Overrides
            </span>
          }
        >
          <div className="h-44 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={decisionSummary} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#22304c" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#b6c2d4"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  stroke="#8b9bb3"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
                <Bar
                  dataKey="count"
                  name="Assessments"
                  radius={[6, 6, 0, 0]}
                  barSize={44}
                  isAnimationActive={false}
                >
                  {decisionSummary.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <ul className="mt-3 divide-y divide-line/80 border-t border-line/80">
            {decisionSummary.map((entry) => (
              <li key={entry.key} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <StatusBadge value={entry.key} dot />
                  <span className="text-xs text-faint">{entry.note}</span>
                </div>
                <span className="font-mono text-xs text-ink">
                  {entry.count}
                  <span className="ml-1.5 text-faint">{entry.percent}%</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-navy-950/70 px-3 py-2 text-[11px] leading-4 text-muted">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-violet-300" aria-hidden="true" />
            <span>
              Mandatory policy violations, revoked accounts, and blocked devices override risk-based
              decisions. Step-up MFA triggers full policy and risk re-evaluation.
            </span>
          </div>
        </Panel>
      </section>
    </div>
  )
}
