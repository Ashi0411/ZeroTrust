import {
  ArrowRight,
  Building2,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import StepUpMfaModal from '../components/mfa/StepUpMfaModal'
import AccessSubNav from '../components/policies/AccessSubNav'
import ProtectedResourceViewModal from '../components/policies/ProtectedResourceViewModal'
import Panel from '../components/ui/Panel'
import { ErrorState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import { env } from '../config/env'
import { SENSITIVITY_DESCRIPTIONS } from '../config/policyConfig'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import {
  accessProtectedResource,
  listResources,
  requestResourceAccess,
} from '../services/policyAccessService'
import { cx } from '../utils/cx'

export default function ProtectedResourcesPage() {
  const { user } = useAuth()
  const { notify } = useToast()

  const [resources, setResources] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)

  const [requestingId, setRequestingId] = useState(null)

  // Decision flow states
  const [grantedSession, setGrantedSession] = useState(null)
  const [stepUpChallenge, setStepUpChallenge] = useState(null)
  const [deniedDecision, setDeniedDecision] = useState(null)

  useEffect(() => {
    let active = true
    listResources()
      .then((items) => {
        if (!active) return
        setResources(items)
        setLoadError(null)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load protected resources from /api/resources.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [refreshTick])

  const triggerReload = useCallback(() => {
    setLoading(true)
    setRefreshTick((n) => n + 1)
  }, [])

  async function evaluateAccess(resource, stepUpToken = null) {
    setRequestingId(resource.id)
    setDeniedDecision(null)
    try {
      const result = await requestResourceAccess({
        resourceId: resource.id,
        stepUpToken,
        currentUser: user,
      })

      if (result.decision === 'ALLOW') {
        let portalData = null
        try {
          portalData = await accessProtectedResource(resource.id, stepUpToken)
        } catch {
          // Display granted modal with PDP summary even if optional content fetch omits highlights.
        }
        setStepUpChallenge(null)
        setGrantedSession({ resource, decision: result, portalData })
        notify({
          tone: 'success',
          title: `Access granted · ${resource.name}`,
          message: result.step_up_verified
            ? 'Step-Up MFA verified and PDP approved resource access.'
            : 'All Zero Trust identity, device, and risk checks passed.',
        })
      } else if (result.decision === 'STEP_UP_MFA') {
        setStepUpChallenge({
          resource,
          accessRequestId: result.access_request_id ?? result.id ?? null,
          reasons: result.reasons ?? [],
        })
        notify({
          tone: 'warning',
          title: 'Step-Up MFA required',
          message: `Verify a fresh TOTP code to re-evaluate access to ${resource.name}.`,
        })
      } else {
        setStepUpChallenge(null)
        setDeniedDecision({
          resource,
          accessRequestId: result.access_request_id ?? result.id ?? null,
          riskScore: result.risk_score ?? null,
          riskLevel: result.risk_level ?? null,
          reasons:
            Array.isArray(result.reasons) && result.reasons.length > 0
              ? result.reasons
              : ['Access denied by Zero Trust Policy Decision Point.'],
        })
        notify({
          tone: 'error',
          title: `Access denied · ${resource.name}`,
          message: 'Zero Trust PDP blocked this request.',
        })
      }
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Access evaluation error',
        message: err instanceof Error ? err.message : 'Unable to reach Policy Decision Point.',
      })
    } finally {
      setRequestingId(null)
    }
  }

  async function handleStepUpVerified(stepUpResult) {
    if (!stepUpChallenge) return
    const targetResource = stepUpChallenge.resource
    const token = stepUpResult?.step_up_token
    if (!token) {
      notify({
        tone: 'error',
        title: 'Step-Up token missing',
        message: 'MFA verification did not return a step_up_token.',
      })
      return
    }
    // Re-submit POST /api/access/request with the fresh step_up_token for full PDP re-evaluation.
    await evaluateAccess(targetResource, token)
  }

  if (loadError && resources.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <AccessSubNav />
        <ErrorState
          title="Protected resources unavailable"
          message={loadError}
          onRetry={triggerReload}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AccessSubNav />
        <button
          type="button"
          disabled={loading}
          onClick={triggerReload}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:opacity-50"
        >
          <RefreshCw className={cx('size-3.5', loading && 'animate-spin')} aria-hidden="true" />
          Refresh
        </button>
      </div>

      <p className="text-xs text-faint">
        <span
          className={cx(
            'mr-2 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider',
            env.useApi
              ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300'
              : 'border-amber-400/30 bg-amber-400/10 text-amber-300',
          )}
        >
          {env.useApi ? 'Live PDP/PEP' : 'Preview Fallback'}
        </span>
        Every request invokes <code className="font-mono text-muted">POST /api/access/request</code>{' '}
        with your verified JWT and browser <code className="font-mono text-muted">X-Device-Id</code>.
      </p>

      {/* Sanitized DENY Decision Explanation Banner */}
      {deniedDecision && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-rose-100"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/20 text-rose-300">
                <ShieldX className="size-5" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-rose-100">
                    Access Denied · {deniedDecision.resource.name}
                  </h2>
                  <StatusBadge value="DENY" dot />
                  {deniedDecision.riskLevel && <StatusBadge value={deniedDecision.riskLevel} />}
                </div>
                <p className="mt-1 text-xs text-rose-200/90">
                  The Policy Decision Point blocked this request based on Zero Trust policy,
                  permission, device trust, or contextual risk evaluation:
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-rose-100">
                  {deniedDecision.reasons.map((reason, idx) => (
                    <li key={`${reason}-${idx}`}>{reason}</li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-rose-200/80">
                  {deniedDecision.accessRequestId && (
                    <span className="font-mono">Ref: {deniedDecision.accessRequestId}</span>
                  )}
                  <Link
                    to="/access-requests"
                    className="font-medium text-cyan-300 hover:underline"
                  >
                    Inspect in Access Request History →
                  </Link>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDeniedDecision(null)}
              aria-label="Dismiss access denied notice"
              className="cursor-pointer rounded p-1 text-rose-200 hover:bg-rose-500/20"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* ABC Technologies Resource Cards */}
      {loading && resources.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={`res-skeleton-${idx}`}
              className="h-56 animate-pulse rounded-xl border border-line bg-navy-900 p-5"
            />
          ))}
        </div>
      ) : (
        <section
          aria-label="ABC Technologies protected resources"
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {resources.map((resource) => {
            const isBusy = requestingId === resource.id
            const sensitivityHint =
              SENSITIVITY_DESCRIPTIONS[resource.sensitivity] ?? 'Protected enterprise resource'

            return (
              <Panel
                key={resource.id}
                className="flex flex-col justify-between"
                title={resource.name}
                description={resource.department}
                action={<StatusBadge value={resource.sensitivity} dot />}
              >
                <div className="flex flex-1 flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <p className="text-xs leading-5 text-muted">
                      {resource.description || sensitivityHint}
                    </p>

                    <dl className="divide-y divide-line/70 rounded-lg border border-line bg-navy-950/60 px-3 text-[11px]">
                      <div className="flex items-center justify-between gap-2 py-2">
                        <dt className="text-faint">Min Device Trust</dt>
                        <dd>
                          <StatusBadge value={resource.min_device_trust} dot />
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2 py-2">
                        <dt className="text-faint">Required Permission</dt>
                        <dd className="font-mono text-ink">{resource.required_permission}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2 py-2">
                        <dt className="text-faint">Resource Code</dt>
                        <dd className="font-mono text-muted">{resource.code}</dd>
                      </div>
                    </dl>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(requestingId) || !resource.is_active}
                    onClick={() => evaluateAccess(resource)}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-navy-950 transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        Evaluating Zero Trust policy…
                      </>
                    ) : (
                      <>
                        {resource.sensitivity === 'CRITICAL' || resource.sensitivity === 'HIGH' ? (
                          <Lock className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Building2 className="size-3.5" aria-hidden="true" />
                        )}
                        Access Resource
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </Panel>
            )
          })}
        </section>
      )}

      {/* Zero Trust Workflow Legend */}
      <div className="grid gap-3 rounded-xl border border-line bg-navy-900/70 p-4 text-xs sm:grid-cols-3">
        <div className="flex items-start gap-2.5">
          <StatusBadge value="ALLOW" dot />
          <p className="text-muted">
            Opens the protected ABC Technologies portal with full contextual decision summary.
          </p>
        </div>
        <div className="flex items-start gap-2.5">
          <KeyRound className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden="true" />
          <p className="text-muted">
            <strong className="text-ink">STEP_UP_MFA</strong> launches TOTP verification to obtain{' '}
            <code className="font-mono text-amber-200">step_up_token</code> and re-evaluates PDP.
          </p>
        </div>
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
          <p className="text-muted">
            <strong className="text-ink">DENY</strong> blocks access with sanitized policy/risk
            reasons — never bypassable by MFA alone.
          </p>
        </div>
      </div>

      {/* ALLOW: Protected Resource View Modal */}
      <ProtectedResourceViewModal
        open={Boolean(grantedSession)}
        resource={grantedSession?.resource ?? null}
        decision={grantedSession?.decision ?? null}
        portalData={grantedSession?.portalData ?? null}
        onClose={() => setGrantedSession(null)}
      />

      {/* STEP_UP_MFA: Reusable Step-Up MFA Verification Modal (Prompt 07) */}
      <StepUpMfaModal
        open={Boolean(stepUpChallenge)}
        resourceName={stepUpChallenge?.resource?.name}
        accessRequestId={stepUpChallenge?.accessRequestId ?? null}
        reasons={stepUpChallenge?.reasons ?? []}
        onVerified={handleStepUpVerified}
        onClose={() => setStepUpChallenge(null)}
      />
    </div>
  )
}
