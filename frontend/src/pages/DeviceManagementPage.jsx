import RecordPage from '../components/common/RecordPage'
import StatusBadge from '../components/ui/StatusBadge'
import { deviceModule } from '../data/modules'

const columns = [
  { key: 'id', label: 'Device', mono: true },
  { key: 'owner', label: 'Owner', mono: true },
  { key: 'platform', label: 'Platform' },
  { key: 'seen', label: 'Last seen' },
  { key: 'trust', label: 'Trust', mono: true, align: 'right' },
  { key: 'status', label: 'Status', render: (row) => <StatusBadge value={row.status} /> },
]

export default function DeviceManagementPage() {
  return (
    <RecordPage
      note="Preview inventory for the device trust module. Replace this table from the FastAPI device service when it is available."
      metrics={deviceModule.metrics}
      tableTitle="Registered devices"
      tableDescription="Posture currently held in the local preview inventory."
      columns={columns}
      rows={deviceModule.rows}
    />
  )
}
