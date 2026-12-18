/**
 * @file DataTable.tsx
 * @module renderer/components
 *
 * Responsibility: Reusable table with column sorting, instant text search, pagination,
 * sticky headers, zebra/hover rows, alignment rules (text left, numbers right), and
 * horizontal scrolling contained inside its card wrapper.
 *
 * Owner: Utku Durmaz (Frontend - Matrix & Student) - D6-4
 * Consumers: Kutluay Aydın (D5-3, D5-4), Utku Durmaz (D6-1)
 * References: SRS NFR-04
 */
import { useId, useState, type ReactNode } from 'react'
import {
  compareValues,
  filterRows,
  nextSort,
  paginate,
  sortRows,
  type SortableColumn,
  type SortDirection,
  type SortState,
} from '../lib/dataTable'
import { useLanguage } from './LanguageProvider'
import { Button } from './ui/Button'
import { Input } from './ui/FormControls'

export {
  compareValues,
  filterRows,
  nextSort,
  paginate,
  sortRows,
  type SortableColumn,
  type SortDirection,
  type SortState,
}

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
    showing: (count: string) => `${count} rows`,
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
    showing: (count: string) => `${count} satır`,
  },
}

export interface DataTableColumn<Row> {
  key: string
  header: string
  render(row: Row): ReactNode
  /** Value used for sorting and searching; omit to make the column unsortable. */
  sortValue?(row: Row): string | number
  /** Text columns align left (default); numeric columns align right with tabular numerals. */
  align?: 'left' | 'right'
}

export interface DataTableProps<Row> {
  columns: DataTableColumn<Row>[]
  rows: Row[]
  getRowKey(row: Row): string
  /** Placeholder for the search box; omit to hide search. */
  searchPlaceholder?: string
  pageSize?: number
  emptyMessage?: string
  ariaLabel?: string
  maxHeightClass?: string
}

export function DataTable<Row>({
  columns,
  rows,
  getRowKey,
  searchPlaceholder,
  pageSize,
  emptyMessage,
  ariaLabel,
  maxHeightClass,
}: DataTableProps<Row>) {
  const { language, numbers } = useLanguage()
  const copy = messages[language]
  const searchId = useId()
  const [sort, setSort] = useState<SortState | null>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  if (rows.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-sm text-[var(--color-ink-muted)]">
        {emptyMessage ?? copy.noData}
      </p>
    )
  }

  const matching = filterRows(rows, columns, searchPlaceholder ? query : '')
  const sorted = sortRows(matching, columns, sort)
  const shown = paginate(sorted, page, pageSize)

  return (
    <div className="grid w-full min-w-0 gap-3">
      {searchPlaceholder && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="w-full max-w-xs">
            <label htmlFor={searchId} className="sr-only">
              {copy.search}
            </label>
            <Input
              id={searchId}
              type="search"
              value={query}
              placeholder={searchPlaceholder}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
            />
          </div>
          <span className="type-caption text-[var(--color-ink-muted)] tabular-nums">
            {copy.showing(numbers.format(matching.length))}
          </span>
        </div>
      )}

      <div
        className={[
          'w-full overflow-x-auto rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)]',
          maxHeightClass ? `${maxHeightClass} overflow-y-auto` : '',
        ]
          .filter(Boolean)
          .join(' ')}
        role={ariaLabel ? 'region' : undefined}
        aria-label={ariaLabel}
        tabIndex={ariaLabel ? 0 : undefined}
      >
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-[var(--color-primary-50)] text-[var(--color-primary-900)]">
            <tr>
              {columns.map((column) => {
                const direction = sort?.key === column.key ? sort.direction : null
                const isRight = column.align === 'right'
                return (
                  <th
                    key={column.key}
                    scope="col"
                    className={[
                      'border-b border-[var(--color-border-subtle)] px-3.5 py-2.5 text-xs font-semibold tracking-wide whitespace-nowrap',
                      isRight ? 'text-right' : 'text-left',
                    ].join(' ')}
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
                        className={[
                          'inline-flex items-center gap-1.5 font-semibold text-[var(--color-primary-900)] hover:text-[var(--color-accent-700)]',
                          isRight ? 'flex-row-reverse' : '',
                        ].join(' ')}
                        title={copy.sortBy(column.header)}
                        onClick={() => {
                          setSort(nextSort(sort, column.key))
                          setPage(1)
                        }}
                      >
                        <span>{column.header}</span>
                        <span
                          aria-hidden="true"
                          className="text-[11px] text-[var(--color-ink-muted)]"
                        >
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
              <tr
                key={getRowKey(row)}
                className="border-b border-[var(--color-border-subtle)] last:border-b-0 odd:bg-[var(--color-surface-card)] even:bg-[var(--color-surface-subtle)]/60 hover:bg-[var(--color-primary-50)]/60"
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={[
                      'px-3.5 py-2.5 align-middle text-[var(--color-ink-primary)]',
                      column.align === 'right' ? 'text-right tabular-nums' : 'text-left',
                    ].join(' ')}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {matching.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-[var(--color-ink-muted)]">
            {copy.noMatches}
          </p>
        )}
      </div>

      {shown.pageCount > 1 && (
        <nav
          className="flex flex-wrap items-center justify-between gap-3 text-sm"
          aria-label={copy.pagination}
        >
          <span
            aria-live="polite"
            className="type-caption text-[var(--color-ink-muted)] tabular-nums"
          >
            {copy.page(numbers.format(shown.page), numbers.format(shown.pageCount))}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={shown.page === 1}
              onClick={() => setPage(shown.page - 1)}
            >
              {copy.previous}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={shown.page === shown.pageCount}
              onClick={() => setPage(shown.page + 1)}
            >
              {copy.next}
            </Button>
          </div>
        </nav>
      )}
    </div>
  )
}
