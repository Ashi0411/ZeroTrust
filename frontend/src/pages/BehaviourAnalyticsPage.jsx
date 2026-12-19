import RecordPage from '../components/common/RecordPage'
import StatusBadge from '../components/ui/StatusBadge'
import { behaviourModule } from '../data/modules'

const columns = [
  { key: 'id', label: 'Signal', mono: true },
  { key: 'principal', label: 'Principal', mono: true },
  { key: 'signal', label: 'Observation' },
  { key: 'deviation', label: 'Deviation', mono: true, align: 'right' },
  { key: 'severity', label: 'Severity', render: (row) => <StatusBadge value={row.severity} /> },
]

export default function BehaviourAnalyticsPage() {
  return (
    <RecordPage
      note="Preview signals from user behaviour analytics. Live baselines will be supplied by the analytics service."
      metrics={behaviourModule.metrics}
      tableTitle="Baseline deviations"
      tableDescription="Activity compared with the learned pattern for each principal."
      columns={columns}
      rows={behaviourModule.rows}
    />
  )
}
