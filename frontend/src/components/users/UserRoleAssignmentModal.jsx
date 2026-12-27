import { AlertTriangle, ArrowUpRight, Check, Loader2, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../utils/cx'
import Modal from '../ui/Modal'

export default function UserRoleAssignmentModal({
  open,
  user,
  rolesCatalog = [],
  onAssignRole,
  onRemoveRole,
  onClose,
}) {
  const [busyRoleId, setBusyRoleId] = useState(null)
  const [error, setError] = useState(null)

  if (!open || !user) return null

  const assignedIds = new Set((user.roles ?? []).map((r) => r.id))

  async function handleToggle(role) {
    setError(null)
    setBusyRoleId(role.id)
    try {
      if (assignedIds.has(role.id)) {
        await onRemoveRole(user.id, role.id)
      } else {
        await onAssignRole(user.id, role.id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update IAM role assignment.')
    } finally {
      setBusyRoleId(null)
    }
  }

  return (
    <Modal
      open={open}
      title={`IAM Role Assignment · ${user.full_name}`}
      description={`Select existing IAM roles to grant or revoke for ${user.email}.`}
      size="md"
      busy={Boolean(busyRoleId)}
      onClose={() => {
        setError(null)
        onClose()
      }}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Link
            to="/iam"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
          >
            Manage IAM role definitions
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            disabled={Boolean(busyRoleId)}
            onClick={() => {
              setError(null)
              onClose()
            }}
            className="cursor-pointer rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-ink hover:border-line-strong"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <ul className="space-y-2">
          {rolesCatalog.map((role) => {
            const assigned = assignedIds.has(role.id)
            const busy = busyRoleId === role.id
            return (
              <li key={role.id}>
                <button
                  type="button"
                  disabled={Boolean(busyRoleId)}
                  onClick={() => handleToggle(role)}
                  className={cx(
                    'flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors disabled:opacity-60',
                    assigned
                      ? 'border-emerald-400/35 bg-emerald-400/[0.07]'
                      : 'border-line bg-navy-950/60 hover:border-line-strong',
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <ShieldCheck
                        className={cx(
                          'size-4 shrink-0',
                          assigned ? 'text-emerald-300' : 'text-faint',
                        )}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-ink">{role.name}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-4 text-faint">
                      {role.description || 'Existing IAM role'}
                    </p>
                  </div>

                  <span
                    className={cx(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border',
                      assigned
                        ? 'border-emerald-400 bg-emerald-400 text-navy-950'
                        : 'border-line bg-navy-900 text-transparent',
                    )}
                  >
                    {busy ? (
                      <Loader2 className="size-3 animate-spin text-cyan-300" aria-hidden="true" />
                    ) : (
                      <Check className="size-3.5" aria-hidden="true" />
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </Modal>
  )
}
