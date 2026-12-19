import { useState } from 'react'
import { operator } from '../../data/operator'
import { useDismiss } from '../../hooks/useDismiss'

export default function ProfileMenu() {
  const [open, setOpen] = useState(false)
  const ref = useDismiss(open, () => setOpen(false))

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
          {operator.initials}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-sm font-medium leading-4 text-ink">{operator.name}</span>
          <span className="block text-[11px] leading-4 text-faint">{operator.role}</span>
        </span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Operator profile"
          className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-line bg-navy-900 p-4 shadow-2xl shadow-black/40"
        >
          <p className="text-sm font-semibold text-ink">{operator.name}</p>
          <p className="mt-1 text-xs text-muted">
            {operator.role} · {operator.unit}
          </p>
          <dl className="mt-4 space-y-2 border-t border-line pt-3 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Console session</dt>
              <dd className="text-ink">Local preview</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Identity provider</dt>
              <dd className="text-ink">Not connected</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  )
}
