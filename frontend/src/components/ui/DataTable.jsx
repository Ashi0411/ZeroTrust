import { cx } from '../../utils/cx'

export default function DataTable({ columns, rows }) {
  return (
    <div className="app-scroll overflow-x-auto">
      <table className="w-full min-w-[720px] border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cx(
                  'border-b border-line px-5 py-3 text-[11px] font-medium uppercase tracking-[0.12em] text-faint',
                  column.align === 'right' && 'text-right',
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-5 py-8 text-center text-sm text-muted">
                No records in this snapshot.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id} className="group hover:bg-white/[0.03]">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cx(
                      'border-b border-line/80 px-5 py-3 text-sm text-muted group-last:border-b-0',
                      column.mono && 'font-mono text-xs text-ink',
                      column.align === 'right' && 'text-right',
                    )}
                  >
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
