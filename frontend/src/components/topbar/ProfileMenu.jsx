import { KeyRound, LogOut, UserCircle2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useDismiss } from '../../hooks/useDismiss'
import StatusBadge from '../ui/StatusBadge'

function computeInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'ZT'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function ProfileMenu() {
  const [open, setOpen] = useState(false)
  const ref = useDismiss(open, () => setOpen(false))
  const { user, roles, mfaEnabled, isPreviewMode, logout } = useAuth()
  const navigate = useNavigate()

  const displayName = user?.full_name || 'ZeroTrust User'
  const primaryRole = roles[0] || 'Employee'
  const initials = computeInitials(displayName)

  async function handleLogout() {
    setOpen(false)
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="flex cursor-pointer items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-navy-800"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-navy-700 font-mono text-xs text-cyan-300">
          {initials}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block max-w-[140px] truncate text-sm font-medium leading-4 text-ink">
            {displayName}
          </span>
          <span className="block text-[11px] leading-4 text-faint">{primaryRole}</span>
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Operator profile"
          className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-line bg-navy-900 p-4 shadow-2xl shadow-black/40"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-faint">{user?.email}</p>
            </div>
            <StatusBadge value={mfaEnabled ? 'Active' : 'Pending'} />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {roles.map((role) => (
              <span
                key={role}
                className="rounded border border-cyan-400/25 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300"
              >
                {role}
              </span>
            ))}
          </div>

          <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Console mode</dt>
              <dd className="font-mono text-ink">{isPreviewMode ? 'Mock preview' : 'Live API'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-faint">TOTP MFA</dt>
              <dd className="text-ink">{mfaEnabled ? 'Enabled' : 'Not configured'}</dd>
            </div>
          </dl>

          <div className="mt-3 space-y-1 border-t border-line pt-3">
            <Link
              to="/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-muted hover:bg-navy-800 hover:text-ink"
            >
              <UserCircle2 className="size-3.5" aria-hidden="true" />
              My profile
            </Link>
            <Link
              to="/mfa"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-muted hover:bg-navy-800 hover:text-ink"
            >
              <KeyRound className="size-3.5" aria-hidden="true" />
              MFA security
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-300 hover:bg-rose-500/10"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
