import Panel from '../components/ui/Panel'
import StatusBadge from '../components/ui/StatusBadge'
import { env } from '../config/env'
import { useAuth } from '../hooks/useAuth'
import { getOrCreateDeviceId } from '../utils/deviceId'

const outcomes = [
  {
    value: 'ALLOW',
    detail: 'Identity, device trust, contextual risk, and dynamic policy checks passed.',
  },
  {
    value: 'STEP_UP_MFA',
    detail: 'Fresh TOTP verification is required to obtain a step_up_token and re-evaluate access.',
  },
  {
    value: 'DENY',
    detail: 'Mandatory Zero Trust control failed or contextual risk exceeded threshold (≥ 70).',
  },
]

export default function SettingsPage() {
  const { user, isPreviewMode } = useAuth()
  const deviceId = getOrCreateDeviceId()

  const integration = [
    { label: 'API base URL', value: env.apiBaseUrl },
    { label: 'Dev proxy target', value: env.proxyTarget },
    { label: 'Dashboard & SOC APIs', value: 'Live FastAPI (/api/dashboard/stats, /api/devices, /api/risk, /api/analytics, /api/security)' },
    { label: 'Auth / PDP / IAM Mode', value: env.useApi ? 'Live FastAPI' : 'Preview fallback (until Checkpoint 4)' },
  ]

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel
        title="API integration"
        description="Centralized Axios client forwards /api requests to FastAPI with JWT Bearer and X-Device-Id."
      >
        <dl className="divide-y divide-line">
          {integration.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <dt className="text-sm text-muted">{row.label}</dt>
              <dd className="text-right font-mono text-xs text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel title="Decision outcomes" description="Canonical PDP outcomes enforced across all ZeroTrust views.">
        <ul className="space-y-4">
          {outcomes.map((outcome) => (
            <li key={outcome.value} className="flex items-start gap-3">
              <StatusBadge value={outcome.value} dot />
              <p className="text-sm leading-5 text-muted">{outcome.detail}</p>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        className="lg:col-span-2"
        title="Active Operator Session"
        description="Current authenticated identity and persistent browser X-Device-Id identifier."
      >
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-[11px] uppercase tracking-[0.14em] text-faint">Signed-in identity</dt>
            <dd className="mt-2 font-mono text-xs text-ink">{user?.email ?? 'Not signed in'}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[0.14em] text-faint">Assigned roles</dt>
            <dd className="mt-2 text-xs text-ink">
              {Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles.join(', ') : '—'}
              {isPreviewMode ? ' (preview)' : ''}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-[0.14em] text-faint">Browser X-Device-Id</dt>
            <dd className="mt-2 font-mono text-xs text-cyan-300">{deviceId}</dd>
          </div>
        </dl>
      </Panel>
    </div>
  )
}
