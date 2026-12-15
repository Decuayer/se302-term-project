/**
 * @file DataTable.tsx
 * @module renderer/components
 *
 * Responsibility: Reusable table with column sorting, instant text search and
 * pagination. Used by the course, classroom and student views.
 *
 * Owner: Utku Durmaz (Frontend - Matrix & Student) - D6-4
 * Consumers: Kutluay Aydın (D5-3, D5-4), Utku Durmaz (D6-1)
 * References: SRS NFR-04
 */
import { useId, useState, type ReactNode } from 'react'
import { useLanguage } from './LanguageProvider'

const messages = {
  en: {
    noData: 'No data.',
    noMatches: 'No rows match the search.',
    search: 'Search the table',
    sortBy: (header: string) => `Sort by ${header}`,
    previous: 'Previous',
    next: 'Next',
    pagination: 'Table pages',
    page: (page: string, count: string) => `Page ${page} of ${count}`,
  },
  tr: {
    noData: 'Veri yok.',
    noMatches: 'Aramayla eşleşen satır yok.',
    search: 'Tabloda ara',
    sortBy: (header: string) => `${header} sütununa göre sırala`,
    previous: 'Önceki',
    next: 'Sonraki',
    pagination: 'Tablo sayfaları',
    page: (page: string, count: string) => `Sayfa ${page} / ${count}`,
  },
}

export interface DataTableColumn<Row> {
  key: string
  header: string
  render(row: Row): ReactNode
  /** Value used for sorting and searching; omit to make the column unsortable. */
  sortValue?(row: Row): string | number
}

export interface DataTableProps<Row> {
  columns: DataTableColumn<Row>[]
  rows: Row[]
  getRowKey(row: Row): string
  /** Placeholder for the search box; omit to hide search. */
  searchPlaceholder?: string
  pageSize?: number
  emptyMessage?: string
}

export type SortDirection = 'asc' | 'desc'

export interface SortState {
  key: string
  direction: SortDirection
}

export interface SortableColumn<Row> {
  key: string
  sortValue?(row: Row): string | number
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

export function compareValues(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return collator.compare(String(a), String(b))
}

export function filterRows<Row>(rows: Row[], columns: SortableColumn<Row>[], query: string): Row[] {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return rows
  return rows.filter((row) =>
    columns.some((column) => {
      const value = column.sortValue?.(row)
      return typeof value === 'string' && value.toLocaleLowerCase().includes(needle)
    }),
  )
}

export function sortRows<Row>(
  rows: Row[],
  columns: SortableColumn<Row>[],
  sort: SortState | null,
): Row[] {
  const column = sort && columns.find((candidate) => candidate.key === sort.key)
  if (!sort || !column?.sortValue) return rows
  const direction = sort.direction === 'asc' ? 1 : -1
  return [...rows].sort(
    (a, b) => direction * compareValues(column.sortValue!(a), column.sortValue!(b)),
  )
}

export function nextSort(current: SortState | null, key: string): SortState | null {
  if (current?.key !== key) return { key, direction: 'asc' }
  if (current.direction === 'asc') return { key, direction: 'desc' }
  return null
}

export function paginate<Row>(rows: Row[], page: number, pageSize?: number) {
  if (!pageSize || pageSize <= 0) return { rows, page: 1, pageCount: 1 }
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(Math.max(1, page), pageCount)
  const start = (current - 1) * pageSize
  return { rows: rows.slice(start, start + pageSize), page: current, pageCount }
}

export function DataTable<Row>({
  columns,
  rows,
  getRowKey,
  searchPlaceholder,
  pageSize,
  emptyMessage,
}: DataTableProps<Row>) {
  const { language, numbers } = useLanguage()
  const copy = messages[language]
  const searchId = useId()
  const [sort, setSort] = useState<SortState | null>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">{emptyMessage ?? copy.noData}</p>
  }

  const matching = filterRows(rows, columns, searchPlaceholder ? query : '')
  const sorted = sortRows(matching, columns, sort)
  const shown = paginate(sorted, page, pageSize)

  return (
    <div className="grid gap-2">
      {searchPlaceholder && (
        <div>
          <label htmlFor={searchId} className="sr-only">
            {copy.search}
          </label>
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder={searchPlaceholder}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
            className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>
      )}

      <table className="w-full border-collapse bg-white text-sm">
        <thead>
          <tr>
            {columns.map((column) => {
              const direction = sort?.key === column.key ? sort.direction : null
              return (
                <th
                  key={column.key}
                  className="border-b border-slate-200 px-3 py-2 text-left"
                  aria-sort={
                    direction === 'asc'
                      ? 'ascending'
                      : direction === 'desc'
                        ? 'descending'
                        : undefined
                  }
                >
                  {column.sortValue ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-semibold"
                      title={copy.sortBy(column.header)}
                      onClick={() => {
                        setSort(nextSort(sort, column.key))
                        setPage(1)
                      }}
                    >
                      {column.header}
                      <span aria-hidden="true" className="text-xs text-slate-400">
                        {direction === 'asc' ? '▲' : direction === 'desc' ? '▼' : '↕'}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {shown.rows.map((row) => (
            <tr key={getRowKey(row)}>
              {columns.map((column) => (
                <td key={column.key} className="border-b border-slate-100 px-3 py-2">
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {matching.length === 0 && <p className="text-sm text-slate-500">{copy.noMatches}</p>}

      {shown.pageCount > 1 && (
        <nav className="flex items-center gap-3 text-sm" aria-label={copy.pagination}>
          <button
            type="button"
            className="rounded-md border border-slate-300 px-3 py-1 disabled:opacity-50"
            disabled={shown.page === 1}
            onClick={() => setPage(shown.page - 1)}
          >
            {copy.previous}
          </button>
          <span aria-live="polite">
            {copy.page(numbers.format(shown.page), numbers.format(shown.pageCount))}
          </span>
          <button
            type="button"
            className="rounded-md border border-slate-300 px-3 py-1 disabled:opacity-50"
            disabled={shown.page === shown.pageCount}
            onClick={() => setPage(shown.page + 1)}
          >
            {copy.next}
          </button>
        </nav>
      )}
    </div>
  )
}
