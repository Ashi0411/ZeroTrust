import { useEffect, useState } from 'react'
import DeviceTrustOverview from '../components/dashboard/DeviceTrustOverview'
import RecentEventsTable from '../components/dashboard/RecentEventsTable'
import RiskDistributionChart from '../components/dashboard/RiskDistributionChart'
import SecurityActivityChart from '../components/dashboard/SecurityActivityChart'
import Panel from '../components/ui/Panel'
import StatCard from '../components/ui/StatCard'
import { env } from '../config/env'
import { loadDashboardSnapshot, readDashboardSnapshot } from '../services/dashboardService'

export default function DashboardPage() {
  const [snapshot, setSnapshot] = useState(() => readDashboardSnapshot())
  const [error, setError] = useState(null)

  useEffect(() => {
    if (snapshot) return undefined

    let active = true
    loadDashboardSnapshot()
      .then((data) => {
        if (active) setSnapshot(data)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load the dashboard')
      })

    return () => {
      active = false
    }
  }, [snapshot])

  if (error) {
    return (
      <Panel title="Dashboard unavailable" description="The console could not read the operational snapshot.">
        <p className="text-sm text-muted">{error}</p>
      </Panel>
    )
  }

  if (!snapshot) {
    return <p className="text-sm text-muted">Loading operational snapshot…</p>
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-faint">
          <span className="mr-2 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
            {env.useApi ? 'Live' : 'Mock'}
          </span>
          Snapshot {snapshot.generatedAt}
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {snapshot.metrics.map((metric) => (
          <StatCard key={metric.id} metric={metric} />
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <SecurityActivityChart className="xl:col-span-2" activity={snapshot.activity} />
        <RiskDistributionChart
          distribution={snapshot.riskDistribution}
          averageRisk={snapshot.averageRisk}
        />
      </section>

      <section className="grid items-start gap-4 xl:grid-cols-5">
        <RecentEventsTable className="xl:col-span-3" events={snapshot.events} />
        <DeviceTrustOverview
          className="xl:col-span-2"
          summary={snapshot.deviceTrust}
          devices={snapshot.watchedDevices}
        />
      </section>
    </div>
  )
}
