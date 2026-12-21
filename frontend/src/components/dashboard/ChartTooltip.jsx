export default function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null

  return (
    <div className="rounded-lg border border-line bg-navy-950 px-3 py-2 shadow-lg shadow-black/40">
      {label != null && label !== '' && (
        <p className="mb-1.5 text-[11px] uppercase tracking-[0.12em] text-faint">{label}</p>
      )}
      <ul className="space-y-1">
        {payload.map((item) => (
          <li key={`${item.dataKey}-${item.name}`} className="flex items-center justify-between gap-6 text-xs">
            <span className="flex items-center gap-2 text-muted">
              <span className="size-1.5 rounded-full" style={{ background: item.color || item.payload?.color }} />
              {item.name}
            </span>
            <span className="font-mono text-ink">{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
