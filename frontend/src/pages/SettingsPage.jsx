import { env } from '../config/env'
import Panel from '../components/ui/Panel'
import StatusBadge from '../components/ui/StatusBadge'

const integration = [
  { label: 'API base URL', value: env.apiBaseUrl },
  { label: 'Dev proxy target', value: env.proxyTarget },
  { label: 'Dashboard source', value: env.useApi ? 'FastAPI' : 'Local mock data' },
  { label: 'Switch', value: 'VITE_USE_API' },
]

const outcomes = [
  {
    value: 'ALLOW',
    detail: 'Identity, device trust, and policy checks passed for this request.',
  },
  {
    value: 'DENY',
    detail: 'The request failed a mandatory control or the contextual risk is too high.',
  },
  {
    value: 'STEP_UP',
    detail: 'Additional verification is required before the decision is reconsidered.',
  },
]

export default function SettingsPage() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel
        title="API integration"
        description="The Vite dev server forwards /api to FastAPI. Pages still render mock data."
      >
        <dl className="divide-y divide-line">
          {integration.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <dt className="text-sm text-muted">{row.label}</dt>
              <dd className="text-right font-mono text-sm text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs leading-5 text-faint">
          Point <span className="font-mono text-muted">loadDashboardSnapshot</span> at the live route in{' '}
          <span className="font-mono text-muted">src/services/dashboardService.js</span> when the response
          matches <span className="font-mono text-muted">src/data/dashboard.js</span>.
        </p>
      </Panel>

      <Panel title="Decision outcomes" description="Labels used across the console for policy results.">
        <ul className="space-y-4">
          {outcomes.map((outcome) => (
            <li key={outcome.value} className="flex gap-3">
              <StatusBadge value={outcome.value} />
              <p className="text-sm leading-5 text-muted">{outcome.detail}</p>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        className="lg:col-span-2"
        title="Operator console"
        description="Authentication is intentionally not implemented in this frontend pass."
      >
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-[11px] uppercase tracking-[0.14em] text-faint">Signed-in identity</dt>
            <dd className="mt-2 text-sm text-ink">Not connected</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[0.14em] text-faint">Session store</dt>
            <dd className="mt-2 text-sm text-ink">None</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[0.14em] text-faint">Displayed profile</dt>
            <dd className="mt-2 text-sm text-ink">Static SOC operator chip</dd>
          </div>
        </dl>
      </Panel>
    </div>
  )
}
