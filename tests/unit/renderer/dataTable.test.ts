/**
 * Unit tests for DataTable sorting, instant search, and pagination helpers [D6-4].
 */
import { describe, expect, it } from 'vitest'
import {
  compareValues,
  filterRows,
  nextSort,
  paginate,
  sortRows,
  type SortableColumn,
} from '../../../src/renderer/lib/dataTable'

interface Row {
  code: string
  room: string
  students: number
}

const columns: SortableColumn<Row>[] = [
  { key: 'code', sortValue: (row) => row.code },
  { key: 'room', sortValue: (row) => row.room },
  { key: 'students', sortValue: (row) => row.students },
]

const rows: Row[] = [
  { code: 'CourseCode_10', room: 'Classroom_02', students: 30 },
  { code: 'CourseCode_02', room: 'Classroom_10', students: 45 },
  { code: 'CourseCode_01', room: 'Classroom_01', students: 20 },
]

describe('DataTable helpers [D6-4]', () => {
  it('compares numbers numerically and strings with natural numeric ordering', () => {
    expect(compareValues(2, 10)).toBeLessThan(0)
    expect(compareValues('CourseCode_02', 'CourseCode_10')).toBeLessThan(0)
    expect(compareValues('Classroom_10', 'Classroom_02')).toBeGreaterThan(0)
  })

  it('cycles sort direction asc -> desc -> null and resets on new column', () => {
    expect(nextSort(null, 'code')).toEqual({ key: 'code', direction: 'asc' })
    expect(nextSort({ key: 'code', direction: 'asc' }, 'code')).toEqual({
      key: 'code',
      direction: 'desc',
    })
    expect(nextSort({ key: 'code', direction: 'desc' }, 'code')).toBeNull()
    expect(nextSort({ key: 'code', direction: 'desc' }, 'room')).toEqual({
      key: 'room',
      direction: 'asc',
    })
  })

  it('sorts rows ascending and descending without mutating input', () => {
    const asc = sortRows(rows, columns, { key: 'code', direction: 'asc' })
    expect(asc.map((r) => r.code)).toEqual(['CourseCode_01', 'CourseCode_02', 'CourseCode_10'])
    expect(rows.map((r) => r.code)).toEqual(['CourseCode_10', 'CourseCode_02', 'CourseCode_01'])

    const desc = sortRows(rows, columns, { key: 'students', direction: 'desc' })
    expect(desc.map((r) => r.students)).toEqual([45, 30, 20])

    expect(sortRows(rows, columns, null)).toBe(rows)
  })

  it('filters rows case-insensitively across string sortValue columns', () => {
    expect(filterRows(rows, columns, '')).toEqual(rows)
    expect(filterRows(rows, columns, '  coursecode_02 ')).toEqual([rows[1]])
    expect(filterRows(rows, columns, 'classroom_01')).toEqual([rows[2]])
    expect(filterRows(rows, columns, 'missing')).toEqual([])
  })

  it('filters rows with Turkish İ/i and I/ı characters accurately', () => {
    const trRows: Row[] = [
      { code: 'İzmirli_101', room: 'Amfi_Şimşek', students: 30 },
      { code: 'Işık_202', room: 'Derslik_01', students: 20 },
    ]
    expect(filterRows(trRows, columns, 'İZMİRLİ')).toEqual([trRows[0]])
    expect(filterRows(trRows, columns, 'ŞİMŞEK')).toEqual([trRows[0]])
    expect(filterRows(trRows, columns, 'IŞIK')).toEqual([trRows[1]])
    expect(filterRows(trRows, columns, 'ışık')).toEqual([trRows[1]])
  })

  it('paginates rows and clamps out-of-range page numbers', () => {
    expect(paginate(rows, 1)).toEqual({ rows, page: 1, pageCount: 1 })
    expect(paginate(rows, 1, 2)).toEqual({ rows: rows.slice(0, 2), page: 1, pageCount: 2 })
    expect(paginate(rows, 2, 2)).toEqual({ rows: rows.slice(2, 3), page: 2, pageCount: 2 })
    expect(paginate(rows, 99, 2)).toEqual({ rows: rows.slice(2, 3), page: 2, pageCount: 2 })
    expect(paginate(rows, 0, 2)).toEqual({ rows: rows.slice(0, 2), page: 1, pageCount: 2 })
  })
})
