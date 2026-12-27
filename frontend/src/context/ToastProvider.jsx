import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { cx } from '../utils/cx'
import { ToastContext } from './toastContext'

const toneMeta = {
  success: {
    icon: CheckCircle2,
    classes: 'border-emerald-400/35 bg-navy-900 text-emerald-200',
    iconClass: 'text-emerald-300',
  },
  error: {
    icon: ShieldAlert,
    classes: 'border-rose-500/40 bg-navy-900 text-rose-200',
    iconClass: 'text-rose-300',
  },
  warning: {
    icon: AlertTriangle,
    classes: 'border-amber-400/35 bg-navy-900 text-amber-200',
    iconClass: 'text-amber-300',
  },
  info: {
    icon: Info,
    classes: 'border-cyan-400/35 bg-navy-900 text-cyan-200',
    iconClass: 'text-cyan-300',
  },
}

export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const notify = useCallback(
    ({ tone = 'info', title, message, durationMs = 4500 }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setToasts((current) => [...current.slice(-3), { id, tone, title, message }])
      if (durationMs > 0) {
        window.setTimeout(() => dismiss(id), durationMs)
      }
      return id
    },
    [dismiss],
  )

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Notifications"
          className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
        >
          {toasts.map((toast) => {
            const meta = toneMeta[toast.tone] ?? toneMeta.info
            const Icon = meta.icon
            return (
              <div
                key={toast.id}
                role="status"
                className={cx(
                  'pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs shadow-2xl shadow-black/50',
                  meta.classes,
                )}
              >
                <div className="flex items-start gap-2.5">
                  <Icon className={cx('mt-0.5 size-4 shrink-0', meta.iconClass)} aria-hidden="true" />
                  <div>
                    {toast.title && <p className="font-semibold text-ink">{toast.title}</p>}
                    {toast.message && <p className="mt-0.5 leading-5 text-muted">{toast.message}</p>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="cursor-pointer rounded p-1 text-faint hover:bg-white/10 hover:text-ink"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </ToastContext.Provider>
  )
}
