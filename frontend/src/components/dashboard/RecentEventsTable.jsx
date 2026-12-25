import { Link } from 'react-router-dom'
import {
  formatEventTypeLabel,
  formatMonitoringTimestamp,
} from '../../config/monitoringConfig'
import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'
import StatusBadge from '../ui/StatusBadge'

const columns = [
  {
    key: 'created_at',
    label: 'Timestamp (UTC)',
    render: (row) => (
      <span className="whitespace-nowrap font-mono text-[11px] text-muted">
        {formatMonitoringTimestamp(row.created_at)}
      </span>
    ),
  },
  {
    key: 'user_email',
    label: 'Principal',
    render: (row) => (
      <span className="font-mono text-xs text-ink">{row.user_email || 'System'}</span>
    ),
  },
  {
    key: 'event_type',
    label: 'Event / Summary',
    render: (row) => (
      <div className="min-w-0 max-w-xs">
        <p className="truncate text-xs font-medium text-ink">{row.summary}</p>
        <p className="truncate font-mono text-[10px] text-faint">
          {formatEventTypeLabel(row.event_type)}
        </p>
      </div>
    ),
  },
  {
    key: 'severity',
    label: 'Severity',
    render: (row) => <StatusBadge value={row.severity} dot />,
  },
  {
    key: 'decision',
    label: 'Decision',
    render: (row) =>
      row.decision ? (
        <StatusBadge value={row.decision} dot />
      ) : (
        <span className="font-mono text-[11px] text-faint">—</span>
      ),
  },
]

export default function RecentEventsTable({ events = [], className }) {
  return (
    <Panel
      className={className}
      padded={false}
      title="Recent Access Decisions & Security Events"
      description="Latest policy decisions and security events recorded in PostgreSQL."
      action={
        <Link to="/monitoring/events" className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
          All events
        </Link>
      }
    >
      <DataTable
        columns={columns}
        rows={events}
        minWidthClass="min-w-[680px]"
        emptyState={
          <p className="py-6 text-center text-xs text-faint">
            No security events or access decisions recorded yet.
          </p>
        }
      />
    </Panel>
  )
}
