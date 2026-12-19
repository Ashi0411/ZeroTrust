import RecordPage from '../components/common/RecordPage'
import StatusBadge from '../components/ui/StatusBadge'
import { accessLogModule } from '../data/modules'

const columns = [
  { key: 'time', label: 'Time', mono: true },
  { key: 'actor', label: 'Actor', mono: true },
  { key: 'action', label: 'Action', mono: true },
  { key: 'resource', label: 'Resource', mono: true },
  { key: 'outcome', label: 'Outcome', render: (row) => <StatusBadge value={row.outcome} /> },
]

export default function AccessLogsPage() {
  return (
    <RecordPage
      note="Preview audit records. The access log will be read from the monitoring store once the API is connected."
      metrics={accessLogModule.metrics}
      tableTitle="Recent access decisions"
      tableDescription="Same overnight window as the dashboard event list."
      columns={columns}
      rows={accessLogModule.rows}
    />
  )
}
