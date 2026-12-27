import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  KeyRound,
  Loader2,
  Pencil,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Panel from '../components/ui/Panel'
import { ErrorState, LoadingState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import UserFormModal from '../components/users/UserFormModal'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { listRoles } from '../services/iamService'
import {
  activateUser,
  assignRoleToUser,
  deactivateUser,
  deleteUser,
  getUserById,
  removeRoleFromUser,
  updateUser,
} from '../services/userService'
import { cx } from '../utils/cx'

function formatUtc(iso) {
  if (!iso) return 'Never'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })} UTC`
}

export default function UserDetailsPage() {
  const { userId } = useParams()
  const navigate = useNavigate()
  const { user: currentUser, hasAnyRole } = useAuth()
  const { notify } = useToast()
  const isAdmin = hasAnyRole('Admin')

  const [record, setRecord] = useState(null)
  const [rolesCatalog, setRolesCatalog] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  const [editOpen, setEditOpen] = useState(false)
  const [confirmType, setConfirmType] = useState(null)
  const [busy, setBusy] = useState(false)
  const [togglingRoleId, setTogglingRoleId] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([getUserById(userId), listRoles().catch(() => [])])
      .then(([userData, catalog]) => {
        if (!active) return
        setRecord(userData)
        setRolesCatalog(catalog)
        setLoadError(null)
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Unable to load user details.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [userId, reloadTick])

  if (loading) return <LoadingState title="Loading user profile…" />
  if (loadError || !record) {
    return (
      <ErrorState
        title="User not found"
        message={loadError || 'This user record could not be loaded.'}
        onRetry={() => {
          setLoading(true)
          setReloadTick((n) => n + 1)
        }}
      />
    )
  }

  const isSelf = record.id === currentUser?.id
  const assignedRoleIds = new Set((record.roles ?? []).map((r) => r.id))

  async function handleSaveEdit(payload) {
    setBusy(true)
    try {
      const updated = await updateUser(record.id, payload)
      setRecord(updated)
      setEditOpen(false)
      notify({ tone: 'success', title: 'User updated', message: `Saved changes for ${updated.full_name}.` })
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmStatusOrDelete() {
    if (!confirmType) return
    setBusy(true)
    try {
      if (confirmType === 'activate') {
        const updated = await activateUser(record.id)
        setRecord(updated)
        notify({ tone: 'success', title: 'Account activated', message: `${updated.email} is now ACTIVE.` })
      } else if (confirmType === 'deactivate') {
        const updated = await deactivateUser(record.id)
        setRecord(updated)
        notify({
          tone: 'warning',
          title: 'Account deactivated',
          message: `${updated.email} is INACTIVE and sessions revoked.`,
        })
      } else {
        await deleteUser(record.id)
        notify({ tone: 'success', title: 'User deleted', message: `Deleted ${record.email}.` })
        navigate('/users', { replace: true })
        return
      }
      setConfirmType(null)
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Action failed',
        message: err instanceof Error ? err.message : 'Unable to update account.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleRole(role) {
    if (!isAdmin) return
    setTogglingRoleId(role.id)
    try {
      const updated = assignedRoleIds.has(role.id)
        ? await removeRoleFromUser(record.id, role.id)
        : await assignRoleToUser(record.id, role.id, rolesCatalog)
      setRecord(updated)
      notify({
        tone: 'success',
        title: assignedRoleIds.has(role.id) ? 'Role removed' : 'Role assigned',
        message: `${role.name} updated for ${updated.full_name}.`,
      })
    } catch (err) {
      notify({
        tone: 'error',
        title: 'Role update failed',
        message: err instanceof Error ? err.message : 'Unable to change IAM role.',
      })
    } finally {
      setTogglingRoleId(null)
    }
  }

  const infoRows = [
    { label: 'User ID', value: record.id, mono: true },
    { label: 'Email', value: record.email, mono: true },
    { label: 'Department', value: record.department || 'Unassigned' },
    { label: 'Failed Login Attempts', value: String(record.failed_login_attempts ?? 0), mono: true },
    { label: 'Locked Until', value: record.locked_until ? formatUtc(record.locked_until) : 'Not locked', mono: true },
    { label: 'Last Login', value: formatUtc(record.last_login_at), mono: true },
    { label: 'Created', value: formatUtc(record.created_at), mono: true },
    { label: 'Updated', value: formatUtc(record.updated_at), mono: true },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/users"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to user directory
        </Link>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-navy-900 px-3 py-1.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-navy-800"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit user
            </button>
            {record.status === 'ACTIVE' ? (
              <button
                type="button"
                disabled={isSelf}
                onClick={() => setConfirmType('deactivate')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-400/20 disabled:opacity-40"
              >
                <UserMinus className="size-3.5" aria-hidden="true" />
                Deactivate
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmType('activate')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-400/20"
              >
                <UserCheck className="size-3.5" aria-hidden="true" />
                Activate
              </button>
            )}
            <button
              type="button"
              disabled={isSelf}
              onClick={() => setConfirmType('delete')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Delete
            </button>
          </div>
        )}
      </div>

      <section className="grid gap-4 lg:grid-cols-12">
        <Panel
          className="lg:col-span-6"
          title={record.full_name}
          description="Identity standing and Zero Trust security metadata (password hash never exposed)."
          action={
            <div className="flex items-center gap-2">
              <StatusBadge value={record.status} dot />
              <StatusBadge value={record.mfa_enabled ? 'Active' : 'Pending'} />
            </div>
          }
        >
          <dl className="divide-y divide-line/80">
            {infoRows.map((row) => (
              <div key={row.label} className="flex items-start justify-between gap-4 py-2.5 text-xs first:pt-0 last:pb-0">
                <dt className="text-faint">{row.label}</dt>
                <dd className={cx('text-right text-ink', row.mono && 'font-mono')}>{row.value}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel
          className="lg:col-span-6"
          title="Assigned IAM Roles"
          description={
            isAdmin
              ? 'Toggle existing IAM roles for this user. Role definitions remain managed in IAM.'
              : 'Current IAM roles assigned to this identity.'
          }
          action={
            isAdmin ? (
              <Link
                to="/iam"
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200"
              >
                IAM console
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-faint">
                <KeyRound className="size-3" aria-hidden="true" />
                Read-only
              </span>
            )
          }
        >
          {isAdmin && rolesCatalog.length > 0 ? (
            <ul className="space-y-2">
              {rolesCatalog.map((role) => {
                const assigned = assignedRoleIds.has(role.id)
                const toggling = togglingRoleId === role.id
                return (
                  <li key={role.id}>
                    <button
                      type="button"
                      disabled={Boolean(togglingRoleId)}
                      onClick={() => handleToggleRole(role)}
                      className={cx(
                        'flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-60',
                        assigned
                          ? 'border-emerald-400/35 bg-emerald-400/[0.07]'
                          : 'border-line bg-navy-950/60 hover:border-line-strong',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <ShieldCheck
                            className={cx('size-4', assigned ? 'text-emerald-300' : 'text-faint')}
                            aria-hidden="true"
                          />
                          <span className="text-xs font-semibold text-ink">{role.name}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-faint">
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
                        {toggling ? (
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
          ) : (
            <div className="flex flex-wrap gap-2">
              {(record.roles ?? []).map((role) => (
                <span
                  key={role.id}
                  className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 font-mono text-xs text-cyan-300"
                >
                  {role.name}
                </span>
              ))}
            </div>
          )}
        </Panel>
      </section>

      <UserFormModal
        open={editOpen}
        initialUser={record}
        rolesCatalog={rolesCatalog}
        busy={busy}
        onSubmit={handleSaveEdit}
        onClose={() => {
          if (!busy) setEditOpen(false)
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmType)}
        title={
          confirmType === 'activate'
            ? `Activate ${record.full_name}?`
            : confirmType === 'deactivate'
              ? `Deactivate ${record.full_name}?`
              : `Delete ${record.full_name}?`
        }
        description={
          confirmType === 'activate'
            ? 'Sets status to ACTIVE and clears login lockout counters.'
            : confirmType === 'deactivate'
              ? 'Sets status to INACTIVE and revokes all active sessions.'
              : 'Permanently deletes this account and cascades sessions and role assignments.'
        }
        confirmLabel={
          confirmType === 'activate'
            ? 'Activate'
            : confirmType === 'deactivate'
              ? 'Deactivate'
              : 'Delete user'
        }
        tone={confirmType === 'activate' ? 'emerald' : confirmType === 'deactivate' ? 'amber' : 'rose'}
        busy={busy}
        onConfirm={handleConfirmStatusOrDelete}
        onCancel={() => {
          if (!busy) setConfirmType(null)
        }}
      />
    </div>
  )
}
