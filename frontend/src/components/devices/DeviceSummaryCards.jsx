import StatCard from '../ui/StatCard'

export default function DeviceSummaryCards({ devices, loading, activeStatus, onSelectStatus }) {
  if (loading && devices.length === 0) {
    return (
      <section aria-label="Device inventory summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`stat-skeleton-${index}`}
            className="h-[132px] animate-pulse rounded-xl border border-line bg-navy-900 p-5"
          >
            <div className="h-3 w-32 rounded bg-navy-800" />
            <div className="mt-5 h-8 w-16 rounded bg-navy-800" />
            <div className="mt-4 h-3 w-40 rounded bg-navy-800" />
          </div>
        ))}
      </section>
    )
  }

  const total = devices.length
  const trustedCount = devices.filter((device) => device.trustStatus === 'Trusted').length
  const unverifiedCount = devices.filter((device) => device.trustStatus === 'Unverified').length
  const blockedCount = devices.filter((device) => device.trustStatus === 'Blocked').length

  const avgTrust = total > 0
    ? Math.round(devices.reduce((sum, device) => sum + device.trustScore, 0) / total)
    : 0
  const trustedPct = total > 0 ? Math.round((trustedCount / total) * 100) : 0
  const unverifiedPct = total > 0 ? Math.round((unverifiedCount / total) * 100) : 0
  const blockedPct = total > 0 ? Math.round((blockedCount / total) * 100) : 0

  const cards = [
    {
      id: 'all',
      statusValue: 'all',
      label: 'Total Registered Devices',
      value: total.toLocaleString('en-US'),
      detail: `Mean simulated trust score ${avgTrust}/100`,
      icon: 'devices',
      tone: 'cyan',
    },
    {
      id: 'trusted',
      statusValue: 'Trusted',
      label: 'Trusted Devices',
      value: trustedCount.toLocaleString('en-US'),
      detail: `${trustedPct}% of registered inventory verified`,
      icon: 'trusted',
      tone: 'emerald',
    },
    {
      id: 'unverified',
      statusValue: 'Unverified',
      label: 'Unverified Devices',
      value: unverifiedCount.toLocaleString('en-US'),
      detail: `${unverifiedPct}% awaiting review or re-verification`,
      icon: 'unverified',
      tone: 'amber',
    },
    {
      id: 'blocked',
      statusValue: 'Blocked',
      label: 'Blocked Devices',
      value: blockedCount.toLocaleString('en-US'),
      detail: `${blockedPct}% quarantined from policy access`,
      icon: 'blocked',
      tone: 'rose',
    },
  ]

  return (
    <section aria-label="Device inventory summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <StatCard
          key={card.id}
          metric={card}
          active={activeStatus === card.statusValue}
          onClick={() =>
            onSelectStatus(activeStatus === card.statusValue && card.statusValue !== 'all' ? 'all' : card.statusValue)
          }
        />
      ))}
    </section>
  )
}
