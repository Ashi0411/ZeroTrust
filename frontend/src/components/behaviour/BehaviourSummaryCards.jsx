import StatCard from '../ui/StatCard'

export default function BehaviourSummaryCards({
  anomalies,
  monitoredUsersCount,
  loading,
  activeSeverity,
  onSelectSeverity,
}) {
  if (loading && anomalies.length === 0) {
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

  const activeUsersWithAnomalies = new Set(
    anomalies
      .filter((item) => item.investigationStatus !== 'Resolved')
      .map((item) => item.user.username),
  ).size

  const totalUsers = Math.max(monitoredUsersCount || 0, activeUsersWithAnomalies)
  const normalUsers = Math.max(0, totalUsers - activeUsersWithAnomalies)
  const normalPct = totalUsers > 0 ? ((normalUsers / totalUsers) * 100).toFixed(1) : '0.0'

  const totalAnomalies = anomalies.length
  const unresolvedCount = anomalies.filter((item) => item.investigationStatus !== 'Resolved').length
  const criticalCount = anomalies.filter((item) => item.severity === 'Critical').length
  const unresolvedCriticalCount = anomalies.filter(
    (item) => item.severity === 'Critical' && item.investigationStatus !== 'Resolved',
  ).length

  const cards = [
    {
      id: 'monitored',
      severityValue: null,
      label: 'Monitored Users',
      value: totalUsers.toLocaleString('en-US'),
      detail: 'Simulated user & service baselines tracked',
      icon: 'users',
      tone: 'cyan',
    },
    {
      id: 'normal',
      severityValue: null,
      label: 'Normal Behaviour',
      value: normalUsers.toLocaleString('en-US'),
      detail: `${normalPct}% within learned mock baseline`,
      icon: 'trusted',
      tone: 'emerald',
    },
    {
      id: 'anomalies',
      severityValue: 'all',
      label: 'Detected Anomalies',
      value: totalAnomalies.toLocaleString('en-US'),
      detail: `${unresolvedCount} active · ${totalAnomalies - unresolvedCount} resolved`,
      icon: 'warning',
      tone: 'amber',
    },
    {
      id: 'critical',
      severityValue: 'Critical',
      label: 'Critical Behaviour Alerts',
      value: criticalCount.toLocaleString('en-US'),
      detail: `${unresolvedCriticalCount} open or investigating`,
      icon: 'risk',
      tone: 'rose',
    },
  ]

  return (
    <section aria-label="Behaviour analytics overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <StatCard
          key={card.id}
          metric={card}
          active={card.severityValue !== null && activeSeverity === card.severityValue}
          onClick={
            card.severityValue !== null
              ? () =>
                  onSelectSeverity(
                    activeSeverity === card.severityValue && card.severityValue !== 'all'
                      ? 'all'
                      : card.severityValue,
                  )
              : undefined
          }
        />
      ))}
    </section>
  )
}
