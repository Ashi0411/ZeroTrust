import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react'
import { useState } from 'react'
import { USER_DEPARTMENTS, USER_STATUSES } from '../../data/usersFallback'
import { cx } from '../../utils/cx'
import { evaluatePasswordRules, isPasswordStrong } from '../../utils/passwordPolicy'
import Modal from '../ui/Modal'

function UserFormContent({ initialUser, rolesCatalog, busy, onSubmit, onClose }) {
  const isEditing = Boolean(initialUser)
  const [fullName, setFullName] = useState(initialUser?.full_name ?? '')
  const [email, setEmail] = useState(initialUser?.email ?? '')
  const [department, setDepartment] = useState(initialUser?.department ?? 'Operations')
  const [status, setStatus] = useState(initialUser?.status ?? 'ACTIVE')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [selectedRoleIds, setSelectedRoleIds] = useState(() => {
    if (isEditing) return (initialUser.roles ?? []).map((r) => r.id)
    const defaultEmp = rolesCatalog.find((r) => r.name.toLowerCase() === 'employee')
    return defaultEmp ? [defaultEmp.id] : []
  })
  const [error, setError] = useState(null)

  const passwordRules = evaluatePasswordRules(password)

  function toggleRole(roleId) {
    setSelectedRoleIds((current) =>
      current.includes(roleId) ? current.filter((id) => id !== roleId) : [...current, roleId],
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError(null)

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.')
      return
    }
    if (!isEditing && (!email.trim() || !email.includes('@'))) {
      setError('Enter a valid corporate email address.')
      return
    }
    if ((!isEditing || password) && !isPasswordStrong(password)) {
      setError('Password must meet all Zero Trust strength requirements.')
      return
    }

    try {
      if (isEditing) {
        await onSubmit({
          fullName: fullName.trim(),
          department: department || null,
          status,
          password: password || undefined,
        })
      } else {
        await onSubmit({
          email: email.trim().toLowerCase(),
          password,
          fullName: fullName.trim(),
          department: department || null,
          status,
          roleIds: selectedRoleIds,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save user.')
    }
  }

  return (
    <Modal
      open
      title={isEditing ? `Edit User · ${initialUser.full_name}` : 'Add Enterprise User'}
      description={
        isEditing
          ? 'Update identity attributes, account status, or perform an admin password reset.'
          : 'Provision a new enterprise user account and assign initial IAM roles.'
      }
      size="md"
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
            form="admin-user-form"
            disabled={busy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-cyan-300 disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
            {isEditing ? 'Save changes' : 'Create user'}
          </button>
        </>
      }
    >
      <form id="admin-user-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="uform-name" className="block text-xs font-medium text-muted">
              Full name
            </label>
            <input
              id="uform-name"
              type="text"
              required
              disabled={busy}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="e.g. Nora Analyst"
              className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="uform-email" className="block text-xs font-medium text-muted">
              Work email
            </label>
            <input
              id="uform-email"
              type="email"
              required={!isEditing}
              disabled={busy || isEditing}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nora@abctech.com"
              className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 font-mono text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none disabled:opacity-60"
            />
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="uform-dept" className="block text-xs font-medium text-muted">
              Department
            </label>
            <select
              id="uform-dept"
              disabled={busy}
              value={department || ''}
              onChange={(event) => setDepartment(event.target.value)}
              className="mt-1.5 w-full cursor-pointer rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink focus:border-cyan-400 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {USER_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="uform-status" className="block text-xs font-medium text-muted">
              Account status
            </label>
            <select
              id="uform-status"
              disabled={busy}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="mt-1.5 w-full cursor-pointer rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink focus:border-cyan-400 focus:outline-none"
            >
              {USER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="uform-password" className="block text-xs font-medium text-muted">
            {isEditing ? 'Reset password (optional)' : 'Temporary password'}
          </label>
          <div className="relative mt-1.5">
            <input
              id="uform-password"
              type={showPassword ? 'text' : 'password'}
              required={!isEditing}
              disabled={busy}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={
                isEditing ? 'Leave blank to keep current password' : 'Strong Argon2id password'
              }
              className="w-full rounded-lg border border-line bg-navy-950 py-2 pl-3 pr-10 text-sm text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-faint hover:bg-navy-800 hover:text-ink"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {(!isEditing || password.length > 0) && (
            <ul className="mt-2 grid gap-1 rounded-lg border border-line/70 bg-navy-950/60 px-3 py-2 sm:grid-cols-2">
              {passwordRules.map((rule) => (
                <li key={rule.id} className="flex items-center gap-1.5 text-[11px]">
                  {rule.passed ? (
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Circle className="size-3.5 shrink-0 text-faint/60" aria-hidden="true" />
                  )}
                  <span className={rule.passed ? 'text-emerald-200' : 'text-faint'}>
                    {rule.label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!isEditing && (
          <div>
            <p className="text-xs font-medium text-muted">Assign existing IAM roles</p>
            <p className="mt-0.5 text-[11px] text-faint">
              Populated from IAM role definitions. Least-privilege Employee is selected by default.
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {rolesCatalog.map((role) => {
                const selected = selectedRoleIds.includes(role.id)
                return (
                  <button
                    key={role.id}
                    type="button"
                    disabled={busy}
                    onClick={() => toggleRole(role.id)}
                    className={cx(
                      'flex cursor-pointer items-start justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors',
                      selected
                        ? 'border-cyan-400/45 bg-cyan-400/10'
                        : 'border-line bg-navy-950/60 hover:border-line-strong',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink">{role.name}</p>
                      <p className="mt-0.5 truncate text-[11px] text-faint">
                        {role.description || 'IAM role'}
                      </p>
                    </div>
                    <span
                      className={cx(
                        'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border',
                        selected
                          ? 'border-cyan-400 bg-cyan-400 text-navy-950'
                          : 'border-line bg-navy-900 text-transparent',
                      )}
                      aria-hidden="true"
                    >
                      <Check className="size-3" />
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </form>
    </Modal>
  )
}

export default function UserFormModal({
  open,
  initialUser = null,
  rolesCatalog = [],
  busy = false,
  onSubmit,
  onClose,
}) {
  if (!open) return null
  return (
    <UserFormContent
      key={initialUser?.id ?? 'new-user'}
      initialUser={initialUser}
      rolesCatalog={rolesCatalog}
      busy={busy}
      onSubmit={onSubmit}
      onClose={onClose}
    />
  )
}
