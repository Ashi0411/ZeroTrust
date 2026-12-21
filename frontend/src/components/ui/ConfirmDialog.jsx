import { AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cx } from '../../utils/cx'

const toneConfig = {
  emerald: {
    icon: CheckCircle2,
    iconWrap: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/30',
    button: 'bg-emerald-500 text-navy-950 hover:bg-emerald-400',
  },
  amber: {
    icon: AlertTriangle,
    iconWrap: 'bg-amber-400/10 text-amber-300 border-amber-400/30',
    button: 'bg-amber-400 text-navy-950 hover:bg-amber-300',
  },
  rose: {
    icon: ShieldAlert,
    iconWrap: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    button: 'bg-rose-500 text-white hover:bg-rose-400',
  },
  cyan: {
    icon: AlertTriangle,
    iconWrap: 'bg-cyan-400/10 text-cyan-300 border-cyan-400/30',
    button: 'bg-cyan-400 text-navy-950 hover:bg-cyan-300',
  },
}

function ConfirmDialogContent({
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone,
  busy,
  details,
  footnote,
  showReasonInput,
  reasonLabel,
  reasonPlaceholder,
  onConfirm,
  onCancel,
}) {
  const [reason, setReason] = useState('')

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !busy) {
        onCancel()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [busy, onCancel])

  const config = toneConfig[tone] ?? toneConfig.amber
  const Icon = config.icon

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onCancel()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        className="w-full max-w-md rounded-xl border border-line bg-navy-900 shadow-2xl shadow-black/60"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-start gap-3">
            <span
              className={cx(
                'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border',
                config.iconWrap,
              )}
            >
              <Icon className="size-[18px]" aria-hidden="true" />
            </span>
            <div>
              <h2 id="confirm-dialog-title" className="text-sm font-semibold text-ink">
                {title}
              </h2>
              <p id="confirm-dialog-description" className="mt-1 text-xs leading-5 text-muted">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close dialog"
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-faint hover:bg-navy-800 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          {details.length > 0 && (
            <dl className="divide-y divide-line/80 rounded-lg border border-line bg-navy-950/60 px-3.5 py-2.5">
              {details.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3 py-1.5 text-xs">
                  <dt className="text-faint">{item.label}</dt>
                  <dd className="text-right font-mono text-ink">{item.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {showReasonInput && (
            <div>
              <label htmlFor="confirm-dialog-reason" className="block text-xs font-medium text-muted">
                {reasonLabel}
              </label>
              <input
                id="confirm-dialog-reason"
                type="text"
                value={reason}
                disabled={busy}
                onChange={(event) => setReason(event.target.value)}
                placeholder={reasonPlaceholder}
                className="mt-1.5 w-full rounded-lg border border-line bg-navy-950 px-3 py-2 text-xs text-ink placeholder:text-faint focus:border-cyan-400 focus:outline-none disabled:opacity-50"
              />
            </div>
          )}

          {footnote && (
            <p className="rounded-lg border border-line/80 bg-navy-850/70 px-3 py-2 text-[11px] leading-4 text-faint">
              {footnote}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="cursor-pointer rounded-lg border border-line bg-navy-850 px-3.5 py-2 text-xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirm(reason)}
            className={cx(
              'cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              config.button,
            )}
          >
            {busy ? 'Applying…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'amber',
  busy = false,
  details = [],
  footnote,
  showReasonInput = false,
  reasonLabel = 'Operator note (optional)',
  reasonPlaceholder = 'Record a brief audit note for this mock action…',
  onConfirm,
  onCancel,
}) {
  if (!open) return null

  return (
    <ConfirmDialogContent
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      tone={tone}
      busy={busy}
      details={details}
      footnote={footnote}
      showReasonInput={showReasonInput}
      reasonLabel={reasonLabel}
      reasonPlaceholder={reasonPlaceholder}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
