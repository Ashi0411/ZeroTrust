import { cx } from '../../utils/cx'

export default function Panel({ title, description, action, children, className, padded = true }) {
  return (
    <section className={cx('flex flex-col rounded-xl border border-line bg-navy-900', className)}>
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">{title}</h2>
            {description && <p className="mt-1 text-xs text-faint">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cx('min-h-0 flex-1', padded && 'p-5')}>{children}</div>
    </section>
  )
}
