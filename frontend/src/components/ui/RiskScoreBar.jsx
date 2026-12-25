import { cx } from '../../utils/cx'

function getRiskBand(score) {
  if (score <= 29) {
    return {
      bar: 'bg-emerald-400',
      text: 'text-emerald-300',
      label: 'Low (0–29)',
    }
  }
  if (score <= 69) {
    return {
      bar: 'bg-amber-400',
      text: 'text-amber-300',
      label: 'Medium (30–69)',
    }
  }
  if (score <= 89) {
    return {
      bar: 'bg-rose-400',
      text: 'text-rose-300',
      label: 'High (70–89)',
    }
  }
  return {
    bar: 'bg-rose-500',
    text: 'text-rose-200',
    label: 'Critical (90–100)',
  }
}

export default function RiskScoreBar({ score, size = 'sm', showBand = false, className }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0))
  const band = getRiskBand(clamped)

  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <span className={cx('font-mono font-medium', size === 'md' ? 'text-base' : 'text-xs', band.text)}>
          {clamped}
          <span className="text-faint">/100</span>
        </span>
        {showBand && <span className="text-[11px] text-faint">{band.label}</span>}
      </div>
      <div
        role="progressbar"
        aria-label={`Risk score ${clamped} out of 100`}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className={cx(
          'w-full overflow-hidden rounded-full bg-navy-800',
          size === 'md' ? 'h-2' : 'h-1.5',
        )}
      >
        <div
          className={cx('h-full rounded-full transition-[width] duration-300', band.bar)}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}
