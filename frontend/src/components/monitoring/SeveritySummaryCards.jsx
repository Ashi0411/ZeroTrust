import StatCard from '../ui/StatCard'

export default function SeveritySummaryCards({
  counts,
  loading,
  activeSeverity = null,
  onSelectSeverity,
}) {
  if (loading && !counts) {
    return (
      <section aria-label="Security severity summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`sev-skeleton-${index}`}
            className="h-[132px] animate-pulse rounded-xl border border-line bg-navy-900 p-5"
          >
            <div className="h-3 w-28 rounded bg-navy-800" />
            <div className="mt-5 h-8 w-16 rounded bg-navy-800" />
            <div className="mt-4 h-3 w-40 rounded bg-navy-800" />
          </div>
        ))}
      </section>
    )
  }

  const total = counts?.total ?? 0
  const critical = counts?.CRITICAL ?? 0
  const high = counts?.HIGH ?? 0
  const medium = counts?.MEDIUM ?? 0
  const low = counts?.LOW ?? 0

  const cards = [
    {
      id: 'CRITICAL',
      label: 'Critical Severity',
      value: critical.toLocaleString('en-US'),
      detail: `${total > 0 ? Math.round((critical / total) * 100) : 0}% of ${total} recorded events`,
      icon: 'risk',
      tone: 'rose',
    },
    {
      id: 'HIGH',
      label: 'High Severity',
      value: high.toLocaleString('en-US'),
      detail: 'High-impact denials, risk spikes & anomalies',
      icon: 'warning',
      tone: 'rose',
    },
    {
      id: 'MEDIUM',
      label: 'Medium Severity',
      value: medium.toLocaleString('en-US'),
      detail: 'Step-up MFA challenges & policy warnings',
      icon: 'activity',
      tone: 'amber',
    },
    {
      id: 'LOW',
      label: 'Low Severity',
      value: low.toLocaleString('en-US'),
      detail: 'Normal ALLOW decisions & informational logs',
      icon: 'trusted',
      tone: 'emerald',
    },
  ]

  return (
    <section aria-label="Security severity summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <StatCard
          key={card.id}
          metric={card}
          active={activeSeverity === card.id}
          onClick={
            onSelectSeverity
              ? () => onSelectSeverity(activeSeverity === card.id ? 'all' : card.id)
              : undefined
          }
        />
      ))}
    </section>
  )
}
