/**
 * @file dataTable.ts
 * @module renderer/lib
 *
 * Responsibility: Pure sorting, instant search filtering, and pagination helpers
 * for DataTable (D6-4). Kept separate from DataTable.tsx so unit tests can import
 * them without JSX.
 */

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
