import StatCard from '../ui/StatCard'

function getAverageBandLabel(score) {
  if (score <= 29) return 'Low band (0–29)'
  if (score <= 69) return 'Medium band (30–69)'
  return 'High band (70–100)'
}

export default function RiskSummaryCards({
  assessments,
  loading,
  activeLevel,
  onSelectLevel,
}) {
  if (loading && assessments.length === 0) {
    return (
      <section aria-label="Risk assessment summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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

  const total = assessments.length
  const lowCount = assessments.filter((item) => item.riskLevel === 'Low').length
  const mediumCount = assessments.filter((item) => item.riskLevel === 'Medium').length
  const highCount = assessments.filter((item) => item.riskLevel === 'High').length
  const overrideCount = assessments.filter((item) => item.policyOverride).length

  const avgScore =
    total > 0
      ? Math.round(assessments.reduce((sum, item) => sum + item.riskScore, 0) / total)
      : 0

  const lowPct = total > 0 ? Math.round((lowCount / total) * 100) : 0
  const mediumPct = total > 0 ? Math.round((mediumCount / total) * 100) : 0
  const highPct = total > 0 ? Math.round((highCount / total) * 100) : 0

  const cards = [
    {
      id: 'total',
      levelValue: 'all',
      label: 'Total Risk Assessments',
      value: total.toLocaleString('en-US'),
      detail: `${overrideCount} mandatory policy overrides`,
      icon: 'assessments',
      tone: 'cyan',
    },
    {
      id: 'low',
      levelValue: 'Low',
      label: 'Low Risk Requests',
      value: lowCount.toLocaleString('en-US'),
      detail: `${lowPct}% in 0–29 score band`,
      icon: 'trusted',
      tone: 'emerald',
    },
    {
      id: 'medium',
      levelValue: 'Medium',
      label: 'Medium Risk Requests',
      value: mediumCount.toLocaleString('en-US'),
      detail: `${mediumPct}% in 30–69 score band`,
      icon: 'warning',
      tone: 'amber',
    },
    {
      id: 'high',
      levelValue: 'High',
      label: 'High Risk Requests',
      value: highCount.toLocaleString('en-US'),
      detail: `${highPct}% in 70–100 score band`,
      icon: 'risk',
      tone: 'rose',
    },
    {
      id: 'average',
      levelValue: null,
      label: 'Average Risk Score',
      value: `${avgScore}`,
      detail: `${getAverageBandLabel(avgScore)} · lower is safer`,
      icon: 'gauge',
      tone: 'violet',
    },
  ]

  return (
    <section aria-label="Risk assessment summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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
