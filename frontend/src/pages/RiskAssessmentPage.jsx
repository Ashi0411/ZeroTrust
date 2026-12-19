import RecordPage from '../components/common/RecordPage'
import StatusBadge from '../components/ui/StatusBadge'
import { riskModule } from '../data/modules'

const columns = [
  { key: 'id', label: 'Assessment', mono: true },
  { key: 'subject', label: 'Subject', mono: true },
  { key: 'context', label: 'Context' },
  { key: 'score', label: 'Score', mono: true, align: 'right' },
  { key: 'level', label: 'Level', render: (row) => <StatusBadge value={row.level} /> },
  {
    key: 'recommendation',
    label: 'Recommendation',
    render: (row) => <StatusBadge value={row.recommendation} />,
  },
]

export default function RiskAssessmentPage() {
  return (
    <RecordPage
      note="Preview scores for the risk engine. The policy decision point will consume these recommendations from FastAPI."
      metrics={riskModule.metrics}
      tableTitle="Contextual assessments"
      tableDescription="Each row is an access context waiting on ALLOW, DENY, or STEP-UP."
      columns={columns}
      rows={riskModule.rows}
    />
  )
}
