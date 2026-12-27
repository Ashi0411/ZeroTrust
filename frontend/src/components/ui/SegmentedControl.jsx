import { cx } from '../../utils/cx'

export default function SegmentedControl({ label, value, options, onChange }) {
  return (
    <div className="flex rounded-lg border border-line p-0.5" role="group" aria-label={label}>
      {options.map((option) => {
        const selected = value === option.id
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.id)}
            className={cx(
              'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium',
              selected ? 'bg-navy-700 text-ink' : 'text-faint hover:text-ink',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
