import { Info, ShieldAlert } from 'lucide-react'
import { useMemo } from 'react'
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
import { RISK_BANDS } from '../../config/riskConfig'
import ChartTooltip from '../dashboard/ChartTooltip'
import RiskDistributionChart from '../dashboard/RiskDistributionChart'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

const decisionPalette = [
  { key: 'ALLOW', label: 'ALLOW', color: '#34d399', note: 'Low contextual risk (0–29)' },
  {
    key: 'STEP_UP_MFA',
    label: 'STEP-UP MFA',
    color: '#fbbf24',
    note: 'Medium risk (30–69) + re-evaluation',
  },
  { key: 'DENY', label: 'DENY', color: '#fb7185', note: 'High/Critical risk (70–100)' },
]

export default function RiskAnalyticsSection({ stats, loading }) {
  const { distribution, averageRisk, factorFrequency, factorCatalog, decisionSummary } = useMemo(() => {
    const total = stats?.total_assessments ?? 0
    const avg = Math.round(stats?.average_score ?? 0)
    const bandCountMap = Object.fromEntries(
      (stats?.distribution ?? []).map((entry) => [entry.level, entry.count]),
    )
    const dist = RISK_BANDS.map((band) => ({
      name: `${band.label} (${band.range})`,
      value: bandCountMap[band.level] ?? 0,
      color: band.color,
    }))

    const decisionMap = Object.fromEntries(
      (stats?.decisions ?? []).map((entry) => [entry.decision, entry.count]),
    )
    const decisions = decisionPalette.map((entry) => {
      const count = decisionMap[entry.key] ?? 0
      const percent = total > 0 ? Math.round((count / total) * 100) : 0
      return { ...entry, count, percent }
    })

    const factors = (stats?.factor_frequency ?? [])
      .map((item) => ({
        id: item.id,
        name: item.label,
        shortName: item.label.length > 26 ? `${item.label.slice(0, 24)}…` : item.label,
        weight: item.weight,
        count: item.triggered_count,
      }))
      .sort((a, b) => b.count - a.count || b.weight - a.weight)

    return {
      distribution: dist,
      averageRisk: avg,
      factorFrequency: factors,
      factorCatalog: stats?.factor_catalog ?? [],
      decisionSummary: decisions,
    }
  }, [stats])

  if (loading && !stats) {
    return (
      <section aria-label="Risk analytics loading" className="grid gap-4 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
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

  return (
    <section
      aria-label="Risk classification, factor frequency, and access decision charts"
      className="grid gap-4 xl:grid-cols-3"
    >
      <RiskDistributionChart
        title="Risk Classification"
        description="Authoritative assessments grouped across 4 canonical RiskLevel bands."
        distribution={distribution}
        averageRisk={averageRisk}
        action={
          <span className="rounded border border-line bg-navy-950 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-faint">
            0–100 Scale
          </span>
        }
      />

      <Panel
        title="Risk Factor Frequency"
        description="Rule-based triggers recorded by the backend risk scoring engine."
        action={
          <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
            {stats?.scoring_methodology || 'rule_based_prototype_v1'}
          </span>
        }
      >
        <div className="h-52 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={factorFrequency}
              layout="vertical"
              margin={{ top: 4, right: 14, left: 4, bottom: 0 }}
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
                width={142}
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
                barSize={14}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {factorCatalog.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line/80 pt-3">
            {factorCatalog.map((factor) => (
              <span
                key={factor.id}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-navy-950 px-2 py-0.5 text-[10px] text-muted"
              >
                <span>{factor.id}</span>
                <span className="font-mono text-cyan-300">+{factor.weight}</span>
              </span>
            ))}
          </div>
        )}

        <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-4 text-faint">
          <Info className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
          <span>
            {stats?.weights_disclaimer ||
              'Deterministic rule-based prototype weights (total = 100); not ML-based.'}
          </span>
        </p>
      </Panel>

      <Panel
        title="Recommended Access Decisions"
        description="Server-issued recommendations mapped from contextual risk bands."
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
                barSize={40}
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
            <li key={entry.key} className="flex items-center justify-between gap-2 py-2">
              <div className="flex items-center gap-2">
                <StatusBadge value={entry.key} dot />
                <span className="hidden text-[11px] text-faint sm:inline">{entry.note}</span>
              </div>
              <span className="font-mono text-xs text-ink">
                {entry.count}
                <span className="ml-1.5 text-faint">{entry.percent}%</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-line bg-navy-950/70 px-3 py-2 text-[11px] leading-4 text-muted">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-violet-300" aria-hidden="true" />
          <span>
            Scores 70–100 (HIGH/CRITICAL) recommend DENY and emit a unified{' '}
            <span className="font-mono text-rose-300">RISK</span> alert.
          </span>
        </div>
      </Panel>
    </section>
  )
}
