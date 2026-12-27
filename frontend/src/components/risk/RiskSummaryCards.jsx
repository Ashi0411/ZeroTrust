import StatCard from '../ui/StatCard'

function getAverageBandLabel(score) {
  if (score <= 29) return 'Low band (0–29)'
  if (score <= 69) return 'Medium band (30–69)'
  if (score <= 89) return 'High band (70–89)'
  return 'Critical band (90–100)'
}

export default function RiskSummaryCards({
  stats,
  loading,
  activeLevel,
  onSelectLevel,
}) {
  if (loading && !stats) {
    return (
      <section
        aria-label="Risk assessment summary"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={`risk-stat-skeleton-${index}`}
            className="h-[132px] animate-pulse rounded-xl border border-line bg-navy-900 p-5"
          >
            <div className="h-3 w-28 rounded bg-navy-800" />
            <div className="mt-5 h-8 w-16 rounded bg-navy-800" />
            <div className="mt-4 h-3 w-36 rounded bg-navy-800" />
          </div>
        ))}
      </section>
    )
  }

  const total = stats?.total_assessments ?? 0
  const avgScore = Math.round(stats?.average_score ?? 0)
  const openAlerts = stats?.open_risk_alerts ?? 0
  const bandMap = Object.fromEntries(
    (stats?.distribution ?? []).map((entry) => [entry.level, entry.count]),
  )

  const lowCount = bandMap.LOW ?? 0
  const mediumCount = bandMap.MEDIUM ?? 0
  const highCount = bandMap.HIGH ?? 0
  const criticalCount = bandMap.CRITICAL ?? 0
  const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0)

  const cards = [
    {
      id: 'total',
      levelValue: 'all',
      label: 'Total Assessments',
      value: total.toLocaleString('en-US'),
      detail: `${openAlerts} open RISK alert${openAlerts === 1 ? '' : 's'}`,
      icon: 'assessments',
      tone: 'cyan',
    },
    {
      id: 'low',
      levelValue: 'LOW',
      label: 'Low Risk (0–29)',
      value: lowCount.toLocaleString('en-US'),
      detail: `${pct(lowCount)}% · recommended ALLOW`,
      icon: 'trusted',
      tone: 'emerald',
    },
    {
      id: 'medium',
      levelValue: 'MEDIUM',
      label: 'Medium Risk (30–69)',
      value: mediumCount.toLocaleString('en-US'),
      detail: `${pct(mediumCount)}% · STEP_UP_MFA`,
      icon: 'warning',
      tone: 'amber',
    },
    {
      id: 'high',
      levelValue: 'HIGH',
      label: 'High / Critical (70–100)',
      value: (highCount + criticalCount).toLocaleString('en-US'),
      detail: `${highCount} High · ${criticalCount} Critical (DENY)`,
      icon: 'risk',
      tone: 'rose',
    },
    {
      id: 'average',
      levelValue: null,
      label: 'Mean Risk Score',
      value: `${avgScore}`,
      detail: `${getAverageBandLabel(avgScore)} · backend calculated`,
      icon: 'gauge',
      tone: 'violet',
    },
  ]

  return (
    <section
      aria-label="Risk assessment summary"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
    >
      {cards.map((card) => (
        <StatCard
          key={card.id}
          metric={card}
          active={card.levelValue !== null && activeLevel === card.levelValue}
          onClick={
            card.levelValue !== null
              ? () =>
                  onSelectLevel(
                    activeLevel === card.levelValue && card.levelValue !== 'all'
                      ? 'all'
                      : card.levelValue,
                  )
              : undefined
          }
        />
      ))}
    </section>
  )
}
