import StatCard from '../ui/StatCard'

export default function UserSummaryCards({
  counts,
  loading,
  activeStatus,
  onSelectStatus,
}) {
  if (loading && !counts) {
    return (
      <section aria-label="User directory summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`user-stat-skeleton-${index}`}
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

  const total = counts?.total ?? 0
  const active = counts?.active ?? 0
  const inactive = counts?.inactive ?? 0
  const suspended = counts?.suspended ?? 0

  const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0)

  const cards = [
    {
      id: 'all',
      statusValue: 'all',
      label: 'Total Users',
      value: total.toLocaleString('en-US'),
      detail: 'Managed ABC Technologies identities',
      icon: 'users',
      tone: 'cyan',
    },
    {
      id: 'active',
      statusValue: 'ACTIVE',
      label: 'Active Users',
      value: active.toLocaleString('en-US'),
      detail: `${pct(active)}% permitted to authenticate`,
      icon: 'trusted',
      tone: 'emerald',
    },
    {
      id: 'inactive',
      statusValue: 'INACTIVE',
      label: 'Inactive Users',
      value: inactive.toLocaleString('en-US'),
      detail: `${pct(inactive)}% deactivated · sessions revoked`,
      icon: 'unverified',
      tone: 'amber',
    },
    {
      id: 'suspended',
      statusValue: 'SUSPENDED',
      label: 'Suspended Users',
      value: suspended.toLocaleString('en-US'),
      detail: `${pct(suspended)}% blocked by Zero Trust PDP`,
      icon: 'blocked',
      tone: 'rose',
    },
  ]

  return (
    <section aria-label="User directory summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <StatCard
          key={card.id}
          metric={card}
          active={activeStatus === card.statusValue}
          onClick={() =>
            onSelectStatus(
              activeStatus === card.statusValue && card.statusValue !== 'all'
                ? 'all'
                : card.statusValue,
            )
          }
        />
      ))}
    </section>
  )
}
