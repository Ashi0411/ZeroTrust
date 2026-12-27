import { AlertTriangle, Loader2, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import {
  CANONICAL_ROLES,
  POLICY_DEVICE_TRUST_LEVELS,
} from '../../config/policyConfig'
import Modal from '../ui/Modal'

function PolicyFormBody({ initialPolicy, resources, busy, onSubmit, onClose }) {
  const isEdit = Boolean(initialPolicy)

  const [name, setName] = useState(initialPolicy?.name ?? '')
  const [resourceId, setResourceId] = useState(initialPolicy?.resource_id ?? '')
  const [allowedRoles, setAllowedRoles] = useState(
    initialPolicy?.allowed_roles ?? ['Admin', 'Manager'],
  )
  const [requiredPermission, setRequiredPermission] = useState(
    initialPolicy?.required_permission ?? '',
  )
  const [minDeviceTrust, setMinDeviceTrust] = useState(
    initialPolicy?.min_device_trust ?? 'TRUSTED',
  )
  const [maxRiskScore, setMaxRiskScore] = useState(
    initialPolicy?.max_risk_score !== undefined ? String(initialPolicy.max_risk_score) : '69',
  )
  const [allowedHoursStart, setAllowedHoursStart] = useState(
    initialPolicy?.allowed_hours_start !== null && initialPolicy?.allowed_hours_start !== undefined
      ? String(initialPolicy.allowed_hours_start)
      : '',
  )
  const [allowedHoursEnd, setAllowedHoursEnd] = useState(
    initialPolicy?.allowed_hours_end !== null && initialPolicy?.allowed_hours_end !== undefined
      ? String(initialPolicy.allowed_hours_end)
      : '',
  )
  const [priority, setPriority] = useState(
    initialPolicy?.priority !== undefined ? String(initialPolicy.priority) : '100',
  )
  const [isEnabled, setIsEnabled] = useState(initialPolicy?.is_enabled ?? true)
  const [error, setError] = useState(null)

  function toggleRole(role) {
    setAllowedRoles((current) =>
      current.includes(role) ? current.filter((item) => item !== role) : [...current, role],
    )
  }

  function handleResourceChange(nextResourceId) {
    setResourceId(nextResourceId)
    if (!requiredPermission.trim() && nextResourceId) {
      const match = resources.find((r) => r.id === nextResourceId)
      if (match?.required_permission) {
        setRequiredPermission(match.required_permission)
      }
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)

    if (name.trim().length < 3) {
      setError('Policy name must be at least 3 characters.')
      return
    }
    if (allowedRoles.length === 0) {
      setError('Select at least one allowed IAM role.')
      return
    }

    const parsedRisk = Number(maxRiskScore)
    if (Number.isNaN(parsedRisk) || parsedRisk < 0 || parsedRisk > 100) {
      setError('Max risk score must be between 0 and 100.')
      return
    }

    const hasStart = allowedHoursStart.trim() !== ''
    const hasEnd = allowedHoursEnd.trim() !== ''
    if (hasStart !== hasEnd) {
      setError('Specify both allowed start and end UTC hours, or leave both blank for 24/7 access.')
      return
    }
    if (hasStart && hasEnd) {
      const startNum = Number(allowedHoursStart)
      const endNum = Number(allowedHoursEnd)
      if (
        Number.isNaN(startNum) ||
        Number.isNaN(endNum) ||
        startNum < 0 ||
        startNum > 23 ||
        endNum < 0 ||
        endNum > 23
      ) {
        setError('Allowed hours must be valid UTC hours from 0 to 23.')
        return
      }
    }

    try {
      await onSubmit({
        name,
        resourceId: resourceId || null,
        allowedRoles,
        requiredPermission: requiredPermission.trim() || null,
        minDeviceTrust,
        maxRiskScore: parsedRisk,
        allowedHoursStart: hasStart ? Number(allowedHoursStart) : null,
        allowedHoursEnd: hasEnd ? Number(allowedHoursEnd) : null,
        priority: Number(priority) || 100,
        isEnabled,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save access policy.')
    }
  }

  return (
    <form id="policy-form" onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="pol-name" className="block text-xs font-medium text-muted">
            Policy Name
          </label>
          <input
            id="pol-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Finance Portal High-Assurance Gate"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="pol-resource" className="block text-xs font-medium text-muted">
            Target Resource
          </label>
          <select
            id="pol-resource"
            value={resourceId}
            onChange={(e) => handleResourceChange(e.target.value)}
            className="mt-1.5 w-full cursor-pointer rounded-lg border border-line bg-navy-950 px-3 py-2 text-xs text-ink focus:border-cyan-400 focus:outline-none"
          >
            <option value="">Global (All Resources)</option>
            {resources.map((res) => (
              <option key={res.id} value={res.id}>
                {res.name} ({res.sensitivity})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="pol-permission" className="block text-xs font-medium text-muted">
            Required Permission (Optional)
          </label>
          <input
            id="pol-permission"
            type="text"
            value={requiredPermission}
            onChange={(e) => setRequiredPermission(e.target.value)}
            placeholder="e.g. resource:finance:access"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 font-mono text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <span className="block text-xs font-medium text-muted">Allowed IAM Roles</span>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {CANONICAL_ROLES.map((role) => {
            const checked = allowedRoles.includes(role)
            return (
              <label
                key={role}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-navy-950/60 px-3 py-2 text-xs text-ink hover:border-line-strong"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleRole(role)}
                  className="size-3.5 accent-cyan-400"
                />
                <span>{role}</span>
              </label>
            )
          })}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="pol-trust" className="block text-xs font-medium text-muted">
            Min Device Trust
          </label>
          <select
            id="pol-trust"
            value={minDeviceTrust}
            onChange={(e) => setMinDeviceTrust(e.target.value)}
            className="mt-1.5 w-full cursor-pointer rounded-lg border border-line bg-navy-950 px-3 py-2 text-xs text-ink focus:border-cyan-400 focus:outline-none"
          >
            {POLICY_DEVICE_TRUST_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="pol-risk" className="block text-xs font-medium text-muted">
            Max Risk Score (0–100)
          </label>
          <input
            id="pol-risk"
            type="number"
            min={0}
            max={100}
            value={maxRiskScore}
            onChange={(e) => setMaxRiskScore(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 font-mono text-xs text-ink focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="pol-priority" className="block text-xs font-medium text-muted">
            Priority (Lower = First)
          </label>
          <input
            id="pol-priority"
            type="number"
            min={1}
            max={1000}
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 font-mono text-xs text-ink focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="pol-start-hour" className="block text-xs font-medium text-muted">
            Allowed Hours Start (UTC 0–23)
          </label>
          <input
            id="pol-start-hour"
            type="number"
            min={0}
            max={23}
            value={allowedHoursStart}
            onChange={(e) => setAllowedHoursStart(e.target.value)}
            placeholder="Blank for 24/7"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 font-mono text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="pol-end-hour" className="block text-xs font-medium text-muted">
            Allowed Hours End (UTC 0–23)
          </label>
          <input
            id="pol-end-hour"
            type="number"
            min={0}
            max={23}
            value={allowedHoursEnd}
            onChange={(e) => setAllowedHoursEnd(e.target.value)}
            placeholder="Blank for 24/7"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 font-mono text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-line bg-navy-950/60 px-3.5 py-2.5 text-xs text-ink">
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={(e) => setIsEnabled(e.target.checked)}
          className="size-4 accent-cyan-400"
        />
        <span>Policy enabled (actively evaluated by Zero Trust PDP)</span>
      </label>

      <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="cursor-pointer rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-cyan-300 disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : (
            <>
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              {isEdit ? 'Save policy changes' : 'Create policy'}
            </>
          )}
        </button>
      </div>
    </form>
  )
}

export default function PolicyFormModal({
  open,
  policy = null,
  resources = [],
  busy = false,
  onSubmit,
  onClose,
}) {
  return (
    <Modal
      open={open}
      title={policy ? `Edit Policy · ${policy.name}` : 'Create Dynamic Access Policy'}
      description="Define Zero Trust evaluation constraints enforced by the central Policy Decision Point."
      size="lg"
      busy={busy}
      onClose={onClose}
    >
      {open && (
        <PolicyFormBody
          key={policy?.id ?? 'new-policy'}
          initialPolicy={policy}
          resources={resources}
          busy={busy}
          onSubmit={onSubmit}
          onClose={onClose}
        />
      )}
    </Modal>
  )
}
