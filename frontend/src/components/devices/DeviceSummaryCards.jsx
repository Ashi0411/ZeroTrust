import StatCard from '../ui/StatCard'

export default function DeviceSummaryCards({ counts, loading, activeStatus, onSelectStatus }) {
  if (loading && !counts) {
    return (
      <section
        aria-label="Device inventory summary"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={`stat-skeleton-${index}`}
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
  const trusted = counts?.trusted ?? 0
  const pending = counts?.pending ?? 0
  const untrusted = counts?.untrusted ?? 0
  const revoked = counts?.revoked ?? 0

  const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0)

  const cards = [
    {
      id: 'all',
      statusValue: 'all',
      label: 'Total Devices',
      value: total.toLocaleString('en-US'),
      detail: 'Backend-authoritative inventory',
      icon: 'devices',
      tone: 'cyan',
    },
    {
      id: 'trusted',
      statusValue: 'TRUSTED',
      label: 'Trusted',
      value: trusted.toLocaleString('en-US'),
      detail: `${pct(trusted)}% verified by SOC`,
      icon: 'trusted',
      tone: 'emerald',
    },
    {
      id: 'pending',
      statusValue: 'PENDING',
      label: 'Pending Approval',
      value: pending.toLocaleString('en-US'),
      detail: `${pct(pending)}% awaiting admin review`,
      icon: 'unverified',
      tone: 'amber',
    },
    {
      id: 'untrusted',
      statusValue: 'UNTRUSTED',
      label: 'Untrusted',
      value: untrusted.toLocaleString('en-US'),
      detail: `${pct(untrusted)}% flagged for drift`,
      icon: 'warning',
      tone: 'rose',
    },
    {
      id: 'revoked',
      statusValue: 'REVOKED',
      label: 'Revoked',
      value: revoked.toLocaleString('en-US'),
      detail: `${pct(revoked)}% blocked by PDP`,
      icon: 'blocked',
      tone: 'violet',
    },
  ]

  return (
    <section
      aria-label="Device inventory summary"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
    >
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
