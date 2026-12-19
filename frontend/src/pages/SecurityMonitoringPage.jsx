import RecordPage from '../components/common/RecordPage'
import StatusBadge from '../components/ui/StatusBadge'
import { monitoringModule } from '../data/modules'

const columns = [
  { key: 'id', label: 'Alert', mono: true },
  { key: 'alert', label: 'Summary' },
  { key: 'source', label: 'Source' },
  { key: 'severity', label: 'Severity', render: (row) => <StatusBadge value={row.severity} /> },
  { key: 'state', label: 'State', render: (row) => <StatusBadge value={row.state} /> },
]

export default function SecurityMonitoringPage() {
  return (
    <RecordPage
      note="Preview queue for security monitoring. Alert intake will move to the FastAPI monitoring module."
      metrics={monitoringModule.metrics}
      tableTitle="Alert queue"
      tableDescription="Open items raised by policy, device trust, and behaviour checks."
      columns={columns}
      rows={monitoringModule.rows}
    />
  )
}
