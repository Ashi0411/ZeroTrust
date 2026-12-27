import StatCard from '../ui/StatCard'

export default function BehaviourSummaryCards({
  trends,
  loading,
  activeSeverity,
  onSelectSeverity,
  onShowActiveOnly,
}) {
  if (loading && !trends) {
    return (
      <section aria-label="Behaviour analytics overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`uba-stat-skeleton-${index}`}
            className="h-[132px] animate-pulse rounded-xl border border-line bg-navy-900 p-5"
          >
            <div className="h-3 w-32 rounded bg-navy-800" />
            <div className="mt-5 h-8 w-20 rounded bg-navy-800" />
            <div className="mt-4 h-3 w-40 rounded bg-navy-800" />
          </div>
        ))}
      </section>
    )
  }

  const monitoredUsers = trends?.monitored_users_count ?? 0
  const totalAnomalies = trends?.total_anomalies ?? 0
  const activeAnomalies = trends?.active_anomalies ?? 0
  const resolvedAnomalies = Math.max(0, totalAnomalies - activeAnomalies)
  const criticalOrHigh = trends?.critical_or_high_anomalies ?? 0
  const windowLabel = trends?.window ?? '7d'

  const cards = [
    {
      id: 'monitored',
      label: 'Monitored Users',
      value: monitoredUsers.toLocaleString('en-US'),
      detail: `Users with activity or login telemetry (${windowLabel})`,
      icon: 'users',
      tone: 'cyan',
      active: false,
      onClick: undefined,
    },
    {
      id: 'total-anomalies',
      label: 'Detected Anomalies',
      value: totalAnomalies.toLocaleString('en-US'),
      detail: `${resolvedAnomalies.toLocaleString('en-US')} resolved · rule_based_uba_v1`,
      icon: 'warning',
      tone: 'amber',
      active: activeSeverity === 'all',
      onClick: () => onSelectSeverity('all'),
    },
    {
      id: 'active-anomalies',
      label: 'Active Anomalies',
      value: activeAnomalies.toLocaleString('en-US'),
      detail: 'Unresolved behavioural alerts awaiting triage',
      icon: 'trusted',
      tone: activeAnomalies > 0 ? 'amber' : 'emerald',
      active: false,
      onClick: onShowActiveOnly,
    },
    {
      id: 'high-critical',
      label: 'High & Critical Alerts',
      value: criticalOrHigh.toLocaleString('en-US'),
      detail: 'Severity HIGH or CRITICAL detections',
      icon: 'risk',
      tone: 'rose',
      active: activeSeverity === 'CRITICAL' || activeSeverity === 'HIGH',
      onClick: () => onSelectSeverity(activeSeverity === 'CRITICAL' ? 'all' : 'CRITICAL'),
    },
  ]

  return (
    <section aria-label="Behaviour analytics overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <StatCard
          key={card.id}
          metric={card}
          active={card.active}
          onClick={card.onClick}
        />
      ))}
    </section>
  )
}
