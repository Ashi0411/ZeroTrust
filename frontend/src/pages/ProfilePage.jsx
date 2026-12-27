import { AlertTriangle, CheckCircle2, KeyRound, Loader2, ShieldCheck, UserCircle2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Panel from '../components/ui/Panel'
import { ErrorState, LoadingState } from '../components/ui/StateFeedback'
import StatusBadge from '../components/ui/StatusBadge'
import { env } from '../config/env'
import { USER_DEPARTMENTS } from '../data/usersFallback'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { getMyProfile, updateMyProfile } from '../services/userService'

export default function ProfilePage() {
  const { refreshProfile } = useAuth()
  const { notify } = useToast()

  const [profile, setProfile] = useState(null)
  const [fullName, setFullName] = useState('')
  const [department, setDepartment] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    let active = true
    getMyProfile()
      .then((data) => {
        if (!active) return
        setProfile(data)
        setFullName(data.full_name || '')
        setDepartment(data.department || '')
        setLoadError(null)
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Unable to load your profile.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick])

  async function handleSave(event) {
    event.preventDefault()
    setSaveError(null)
    if (fullName.trim().length < 2) {
      setSaveError('Full name must be at least 2 characters.')
      return
    }

    setSaving(true)
    try {
      const updated = await updateMyProfile({
        fullName: fullName.trim(),
        department: department || null,
      })
      setProfile(updated)
      if (env.useApi) {
        await refreshProfile().catch(() => {})
      }
      notify({
        tone: 'success',
        title: 'Profile updated',
        message: 'Your identity details have been saved.',
      })
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to update profile.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState title="Loading your profile…" />
  if (loadError || !profile) {
    return (
      <ErrorState
        title="Profile unavailable"
        message={loadError || 'Unable to fetch /api/users/me/profile.'}
        onRetry={() => {
          setLoading(true)
          setReloadTick((n) => n + 1)
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-faint">
        <span className="mr-2 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
          {env.useApi ? 'Live' : 'Fallback Mock'}
        </span>
        Self-service profile (`/api/users/me/profile`) — role &amp; status changes require an Admin
      </p>

      <section className="grid gap-4 lg:grid-cols-12">
        <Panel
          className="lg:col-span-6"
          title="Edit Profile"
          description="Update safe identity attributes (`full_name` and `department`)."
          action={<StatusBadge value={profile.status} dot />}
        >
          <form onSubmit={handleSave} className="space-y-4">
            {saveError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true" />
                <span>{saveError}</span>
              </div>
            )}

            <div>
              <label htmlFor="profile-email" className="block text-xs font-medium text-muted">
                Work email (read-only)
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                value={profile.email}
                className="mt-1.5 w-full rounded-lg border border-line bg-navy-950/60 px-3 py-2 font-mono text-xs text-faint"
              />
            </div>

            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-muted">
                Full name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                disabled={saving}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-sm text-ink focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-dept" className="block text-xs font-medium text-muted">
                Department
              </label>
              <select
                id="profile-dept"
                disabled={saving}
                value={department}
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

            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-cyan-300 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
              )}
              Save profile
            </button>
          </form>
        </Panel>

        <Panel
          className="lg:col-span-6"
          title="Zero Trust Identity & Access Posture"
          description="Assigned IAM roles, effective permissions, and MFA status."
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-navy-950/60 p-3.5">
              <div className="flex items-center gap-2.5">
                <KeyRound className="size-4 text-cyan-300" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-ink">Multi-Factor Authentication</p>
                  <p className="text-[11px] text-faint">
                    {profile.mfa_enabled ? 'TOTP enrolled and ready for step-up' : 'Enrollment recommended'}
                  </p>
                </div>
              </div>
              <Link
                to="/mfa"
                className="rounded-lg border border-line bg-navy-850 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:border-line-strong"
              >
                Manage MFA
              </Link>
            </div>

            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">
                <ShieldCheck className="size-3.5 text-cyan-300" aria-hidden="true" />
                Assigned Roles ({(profile.roles ?? []).length})
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(profile.roles ?? []).map((role) => (
                  <span
                    key={role.id}
                    className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 font-mono text-xs text-cyan-300"
                  >
                    {role.name}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">
                <UserCircle2 className="size-3.5 text-cyan-300" aria-hidden="true" />
                Effective Permissions ({(profile.permissions ?? []).length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(profile.permissions ?? []).map((perm) => (
                  <span
                    key={perm}
                    className="rounded border border-line bg-navy-950 px-2 py-0.5 font-mono text-[10px] text-muted"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Panel>
      </section>
    </div>
  )
}
