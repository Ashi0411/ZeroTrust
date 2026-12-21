import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { cx } from '../../utils/cx'

function isInteractiveTarget(target) {
  return Boolean(target.closest('button, a, input, select, textarea, [data-no-row-click]'))
}

export default function DataTable({
  columns,
  rows,
  minWidthClass = 'min-w-[720px]',
  onRowClick,
  selectedRowId,
  sortBy,
  sortDirection,
  onSort,
  loading = false,
  skeletonRows = 6,
  emptyState,
}) {
  return (
    <div className="app-scroll overflow-x-auto">
      <table className={cx('w-full border-separate border-spacing-0 text-left', minWidthClass)}>
        <thead>
          <tr>
            {columns.map((column) => {
              const sortable = Boolean(column.sortable && onSort)
              const isSorted = sortable && sortBy === column.sortKey
              const SortIcon = !isSorted
                ? ArrowUpDown
                : sortDirection === 'asc'
                  ? ArrowUp
                  : ArrowDown

              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    isSorted ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined
                  }
                  className={cx(
                    'border-b border-line px-4 py-3 text-[11px] font-medium uppercase tracking-[0.12em] text-faint first:pl-5 last:pr-5',
                    column.align === 'right' && 'text-right',
                    column.headerClassName,
                  )}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => onSort(column.sortKey)}
                      className={cx(
                        'inline-flex cursor-pointer items-center gap-1.5 uppercase tracking-[0.12em] transition-colors hover:text-ink',
                        isSorted && 'text-cyan-300',
                        column.align === 'right' && 'flex-row-reverse',
                      )}
                    >
                      <span>{column.label}</span>
                      <SortIcon className="size-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            Array.from({ length: skeletonRows }).map((_, index) => (
              <tr key={`skeleton-${index}`}>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className="border-b border-line/80 px-4 py-3.5 first:pl-5 last:pr-5"
                  >
                    <div className="h-4 w-3/4 animate-pulse rounded bg-navy-800" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-5 py-10 text-center text-sm text-muted">
                {emptyState ?? 'No records in this snapshot.'}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const selected = selectedRowId != null && row.id === selectedRowId
              return (
                <tr
                  key={row.id}
                  onClick={
                    onRowClick
                      ? (event) => {
                          if (!isInteractiveTarget(event.target)) {
                            onRowClick(row)
                          }
                        }
                      : undefined
                  }
                  className={cx(
                    'group transition-colors',
                    onRowClick && 'cursor-pointer',
                    selected ? 'bg-cyan-400/[0.07]' : 'hover:bg-white/[0.03]',
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cx(
                        'border-b border-line/80 px-4 py-3 text-sm text-muted first:pl-5 last:pr-5 group-last:border-b-0',
                        column.mono && 'font-mono text-xs text-ink',
                        column.align === 'right' && 'text-right',
                        column.cellClassName,
                      )}
                    >
                      {column.render ? column.render(row) : row[column.key]}
                    </td>
                  ))}
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
