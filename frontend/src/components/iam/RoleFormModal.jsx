import { AlertTriangle, Loader2 } from 'lucide-react'
import { useState } from 'react'
import Modal from '../ui/Modal'

function RoleFormContent({ initialRole, busy, onSubmit, onClose }) {
  const isEditing = Boolean(initialRole)
  const [name, setName] = useState(initialRole?.name ?? '')
  const [description, setDescription] = useState(initialRole?.description ?? '')
  const [error, setError] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)
    if (name.trim().length < 2) {
      setError('Role name must be at least 2 characters.')
      return
    }
    try {
      await onSubmit({ name: name.trim(), description: description.trim() })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save role.')
    }
  }

  return (
    <Modal
      open
      title={isEditing ? `Edit role: ${initialRole.name}` : 'Create IAM Role'}
      description={
        isEditing
          ? 'Update role display details. System role names are protected by IAM policy.'
          : 'Define a custom RBAC role. Permissions can be attached immediately after creation.'
      }
      size="sm"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-muted hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="iam-role-form"
            disabled={busy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-cyan-300 disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
            {isEditing ? 'Save changes' : 'Create role'}
          </button>
        </>
      }
    >
      <form id="iam-role-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label htmlFor="iam-role-name" className="block text-xs font-medium text-muted">
            Role name
          </label>
          <input
            id="iam-role-name"
            type="text"
            required
            disabled={busy || Boolean(initialRole?.is_system)}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Compliance Auditor"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none disabled:opacity-60"
          />
          {initialRole?.is_system && (
            <p className="mt-1 text-[11px] text-faint">
              Built-in system role names are immutable.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="iam-role-desc" className="block text-xs font-medium text-muted">
            Description
          </label>
          <textarea
            id="iam-role-desc"
            rows={3}
            disabled={busy}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Describe least-privilege responsibilities for this role…"
            className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none disabled:opacity-60"
          />
        </div>
      </form>
    </Modal>
  )
}

export default function RoleFormModal({ open, initialRole = null, busy = false, onSubmit, onClose }) {
  if (!open) return null
  return (
    <RoleFormContent
      key={initialRole?.id ?? 'new-role'}
      initialRole={initialRole}
      busy={busy}
      onSubmit={onSubmit}
      onClose={onClose}
    />
  )
}
