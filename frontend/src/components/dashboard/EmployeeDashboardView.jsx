import { ArrowRight, Building2, KeyRound, Laptop, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatAccessTimestamp } from '../../config/policyConfig'
import { cx } from '../../utils/cx'
import Panel from '../ui/Panel'
import StatCard from '../ui/StatCard'
import StatusBadge from '../ui/StatusBadge'
import QuickModuleNav from './QuickModuleNav'

/**
 * Employee Security & Resources Overview Dashboard.
 * Consumes only Employee-accessible endpoints (`/users/me/profile`, `/devices`,
 * `/resources`, `/access/requests`) — never invokes SOC-only `/dashboard/stats`.
 */
export default function EmployeeDashboardView({ user, data, loading, onRefresh }) {
  const profile = data?.profile ?? user
  const mfaEnabled = Boolean(profile?.mfa_enabled)
  const devices = data?.devices ?? []
  const resources = data?.resources ?? []
  const recentRequests = data?.recentRequests ?? []
  const blockedCount = recentRequests.filter((r) => r.decision === 'DENY').length

  const metrics = [
    {
      id: 'account',
      label: 'Account Standing',
      value: profile?.status ?? 'ACTIVE',
      detail: profile?.email ?? 'Authenticated employee identity',
      icon: 'users',
      tone: 'emerald',
    },
    {
      id: 'mfa',
      label: 'MFA Protection',
      value: mfaEnabled ? 'Enabled' : 'Not Configured',
      detail: mfaEnabled
        ? 'TOTP authenticator ready for Step-Up challenges'
        : 'Configure TOTP MFA to unlock sensitive portals',
      icon: 'trusted',
      tone: mfaEnabled ? 'emerald' : 'amber',
    },
    {
      id: 'devices',
      label: 'My Registered Devices',
      value: String(data?.totalDevices ?? 0),
      detail: `${data?.trustedDevices ?? 0} trusted · ${data?.pendingOrUntrusted ?? 0} pending/untrusted`,
      icon: 'activity',
      tone: (data?.trustedDevices ?? 0) > 0 ? 'cyan' : 'amber',
    },
    {
      id: 'requests',
      label: 'Recent Access Requests',
      value: String(data?.totalRequests ?? recentRequests.length),
      detail: `${blockedCount} blocked in recent history`,
      icon: blockedCount > 0 ? 'warning' : 'trusted',
      tone: blockedCount > 0 ? 'rose' : 'cyan',
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-faint">
          <span className="mr-2 rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-300">
            Employee Overview
          </span>
          Personal Zero Trust security posture &amp; ABC Technologies protected resources
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:opacity-50"
        >
          <RefreshCw className={cx('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Personal Security KPIs */}
      <section aria-label="Employee security overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <StatCard key={metric.id} metric={metric} />
        ))}
      </section>

      {!mfaEnabled && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 text-xs text-amber-100">
          <span className="flex items-center gap-2">
            <KeyRound className="size-4 shrink-0 text-amber-300" aria-hidden="true" />
            Enable TOTP Multi-Factor Authentication to pass Step-Up MFA challenges on HIGH and
            CRITICAL ABC Technologies portals.
          </span>
          <Link
            to="/mfa"
            className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-navy-950 hover:bg-amber-300"
          >
            Set up MFA
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Protected Resources & My Devices */}
      <div className="grid gap-4 xl:grid-cols-5">
        <Panel
          className="xl:col-span-3"
          title="ABC Technologies Protected Resources"
          description="Request access to enterprise portals via continuous Zero Trust verification."
          action={
            <Link to="/resources" className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
              Open portal hub
            </Link>
          }
        >
          {resources.length === 0 ? (
            <p className="py-6 text-center text-xs text-faint">No protected resources available.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {resources.map((res) => (
                <Link
                  key={res.id}
                  to="/resources"
                  className="flex flex-col justify-between gap-2 rounded-xl border border-line bg-navy-950/60 p-3.5 transition-colors hover:border-cyan-400/40 hover:bg-navy-850"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">{res.name}</p>
                      <p className="text-[11px] text-faint">{res.department}</p>
                    </div>
                    <StatusBadge value={res.sensitivity} dot />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-cyan-300">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="size-3" aria-hidden="true" />
                      Request access
                    </span>
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          className="xl:col-span-2"
          title="My Registered Devices"
          description="Trust status of your enrolled browsers and workstations."
          action={
            <Link to="/devices" className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
              Manage devices
            </Link>
          }
        >
          {devices.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line px-4 py-8 text-center text-xs text-faint">
              <Laptop className="size-5" aria-hidden="true" />
              No registered devices yet. Register this browser under Device Management.
            </div>
          ) : (
            <ul className="divide-y divide-line/80">
              {devices.slice(0, 5).map((dev) => (
                <li key={dev.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-ink">{dev.name}</p>
                    <p className="truncate text-[11px] text-faint">
                      {dev.os_family} · Trust {dev.trust_score}/100
                    </p>
                  </div>
                  <StatusBadge value={dev.trust_status} dot />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Recent Personal Access Decisions */}
      <Panel
        title="My Recent Access Decisions"
        description="Latest Zero Trust PDP decisions for your resource requests."
        action={
          <Link to="/access-requests" className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
            Full history
          </Link>
        }
      >
        {recentRequests.length === 0 ? (
          <p className="py-6 text-center text-xs text-faint">
            No access requests recorded yet. Visit Protected Resources to open a portal.
          </p>
        ) : (
          <ul className="divide-y divide-line/75">
            {recentRequests.slice(0, 5).map((req) => (
              <li
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">
                    {req.resource_name ?? req.resource?.name ?? req.resource_id}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-faint">
                    {formatAccessTimestamp(req.created_at)}
                    {req.risk_score !== null && req.risk_score !== undefined
                      ? ` · Risk ${req.risk_score}/100`
                      : ''}
                  </p>
                </div>
                <StatusBadge value={req.decision} dot />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <QuickModuleNav />
    </div>
  )
}
