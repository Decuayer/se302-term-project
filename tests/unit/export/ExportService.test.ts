/**
 * Unit tests for ExportService.
 * Owner: Mehmet Çağan Karataş - D2-5, D2-6
 * Replace each it.todo with a real test when the task is implemented.
 */
import { describe, it } from 'vitest'

describe('ExportService [D2-5]', () => {
  it.todo('builds Courses, Classrooms, Students and DailySlots tables')
  it.todo('writes CSV files with correct RFC 4180 quoting and optional UTF-8 BOM / delimiter')
  it.todo('writes an .xlsx workbook with one formatted sheet per table')
  it.todo(
    'builds scoped exports for single course, single classroom roster (with signature column), single student, daily matrix, and proctor rosters',
  )
})

describe('ExportService.buildPrintableHtml [D2-6]', () => {
  it.todo('includes every exam of the schedule with clean print CSS')
  it.todo('renders scoped printable HTML for individual classrooms, courses, and students')
})
