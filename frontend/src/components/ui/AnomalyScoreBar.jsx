import { cx } from '../../utils/cx'

function getAnomalyTier(score) {
  if (score >= 85) {
    return {
      bar: 'bg-rose-500',
      text: 'text-rose-200',
      label: 'Critical deviation',
    }
  }
  if (score >= 65) {
    return {
      bar: 'bg-rose-400',
      text: 'text-rose-300',
      label: 'High deviation',
    }
  }
  if (score >= 40) {
    return {
      bar: 'bg-amber-400',
      text: 'text-amber-300',
      label: 'Moderate deviation',
    }
  }
  return {
    bar: 'bg-emerald-400',
    text: 'text-emerald-300',
    label: 'Low deviation',
  }
}

export default function AnomalyScoreBar({ score, size = 'sm', showTier = false, className }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0))
  const tier = getAnomalyTier(clamped)

  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <span className={cx('font-mono font-medium', size === 'md' ? 'text-base' : 'text-xs', tier.text)}>
          {clamped}
          <span className="text-faint">/100</span>
        </span>
        {showTier && <span className="text-[11px] text-faint">{tier.label}</span>}
      </div>
      <div
        role="progressbar"
        aria-label={`Anomaly score ${clamped} out of 100`}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className={cx(
          'w-full overflow-hidden rounded-full bg-navy-800',
          size === 'md' ? 'h-2' : 'h-1.5',
        )}
      >
        <div
          className={cx('h-full rounded-full transition-[width] duration-300', tier.bar)}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}
