import DataTable from '../ui/DataTable'
import Panel from '../ui/Panel'

export default function RecordPage({ note, metrics, tableTitle, tableDescription, columns, rows }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{note}</p>
      <section className="grid gap-4 sm:grid-cols-3">
        {metrics.map((metric) => (
          <article key={metric.label} className="rounded-xl border border-line bg-navy-900 px-5 py-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-faint">{metric.label}</p>
            <p className="mt-2 font-mono text-2xl text-ink">{metric.value}</p>
            <p className="mt-1 text-xs text-muted">{metric.detail}</p>
          </article>
        ))}
      </section>
      <Panel padded={false} title={tableTitle} description={tableDescription}>
        <DataTable columns={columns} rows={rows} />
      </Panel>
    </div>
  )
}
