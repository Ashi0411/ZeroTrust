import { Link } from 'react-router-dom'
import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

const columns = [
  { key: 'time', label: 'Time', mono: true },
  { key: 'principal', label: 'Principal', mono: true },
  { key: 'event', label: 'Event' },
  { key: 'resource', label: 'Resource', mono: true },
  { key: 'risk', label: 'Risk', render: (row) => <StatusBadge value={row.risk} /> },
  { key: 'decision', label: 'Decision', render: (row) => <StatusBadge value={row.decision} /> },
]

export default function RecentEventsTable({ events, className }) {
  return (
    <Panel
      className={className}
      padded={false}
      title="Recent Security Events"
      description="Latest policy decisions from continuous verification."
      action={
        <Link to="/monitoring" className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
          Open monitor
        </Link>
      }
    >
      <DataTable columns={columns} rows={events} />
    </Panel>
  )
}
