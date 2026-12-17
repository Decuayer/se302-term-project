/**
 * Unit tests for ExportService (D2-5 CSV/Excel, D2-6 printable HTML/PDF, and scoped exports).
 * Owner: Mehmet Çağan Karataş - D2-5, D2-6
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import ExcelJS from 'exceljs'
import { afterAll, describe, expect, it } from 'vitest'
import { cloneAppSettings, DEFAULT_APP_SETTINGS } from '../../../src/core/config/settings'
import { ExportService, serializeCsv } from '../../../src/core/export/ExportService'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { TimeSlot } from '../../../src/core/models/TimeSlot'

const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'exam-export-test-'))
afterAll(() => rmSync(tempRoot, { recursive: true, force: true }))

function sampleSchedule(): Schedule {
  return new Schedule(2, 4, [
    new ExamAssignment('CourseCode_01', 'Classroom_01', new TimeSlot(0, 0, '09:00–11:00'), [
      'Std_ID_002',
      'Std_ID_001',
    ]),
    new ExamAssignment('CourseCode_01', 'Classroom_02', new TimeSlot(0, 0, '09:00–11:00'), [
      'Std_ID_003',
    ]),
    new ExamAssignment('CourseCode_02', 'Classroom_01', new TimeSlot(1, 2, '14:00–16:00'), [
      'Std_ID_001',
      'Std_ID_004',
    ]),
  ])
}

const classrooms = [
  { classroomId: 'Classroom_01', capacity: 40 },
  { classroomId: 'Classroom_02', capacity: 30 },
  { classroomId: 'Classroom_03', capacity: 25 },
]

describe('ExportService [D2-5]', () => {
  const service = new ExportService()

  it('builds Courses, Classrooms, Students and DailySlots tables', () => {
    const tables = service.buildTables(sampleSchedule(), { classrooms })
    expect(tables.map((t) => t.name)).toEqual(['Courses', 'Classrooms', 'Students', 'DailySlots'])

    const [courses, rooms, students, daily] = tables
    expect(courses.rows).toHaveLength(3)
    expect(courses.rows[0]).toEqual([
      'CourseCode_01',
      'Day 1',
      '09:00–11:00',
      'Classroom_01',
      '2',
      '40',
      '5%',
    ])
    expect(rooms.rows).toHaveLength(3)
    expect(students.rows).toHaveLength(5)
    // Students sorted naturally: Std_ID_001 has 2 exams
    expect(students.rows.filter((r) => r[0] === 'Std_ID_001')).toHaveLength(2)
    expect(daily.rows).toHaveLength(3)
  })

  it('writes CSV files with correct quoting, custom delimiter, and optional BOM', async () => {
    const quoted = serializeCsv(
      {
        name: 'Test',
        headers: ['A', 'B'],
        rows: [['hello, "world"', 'line1\nline2']],
      },
      { delimiter: ',', includeBom: true },
    )
    expect(quoted.startsWith('\uFEFF')).toBe(true)
    expect(quoted).toContain('"hello, ""world"""')
    expect(quoted).toContain('"line1\nline2"')

    const settings = cloneAppSettings(DEFAULT_APP_SETTINGS)
    settings.export.csvDelimiter = ';'
    settings.export.csvIncludeBom = false

    const outDir = path.join(tempRoot, 'csv-bundle')
    const written = await service.exportCsv(sampleSchedule(), outDir, { classrooms, settings })
    expect(written).toHaveLength(4)
    for (const file of written) expect(existsSync(file)).toBe(true)

    const coursesCsv = readFileSync(path.join(outDir, 'Courses.csv'), 'utf8')
    expect(coursesCsv.startsWith('\uFEFF')).toBe(false)
    expect(coursesCsv).toContain('CourseCode_01;Day 1;09:00–11:00;Classroom_01;2;40;5%')
  })

  it('writes an .xlsx workbook with one sheet per table', async () => {
    const xlsxPath = path.join(tempRoot, 'schedule.xlsx')
    await service.exportExcel(sampleSchedule(), xlsxPath, { classrooms })
    expect(existsSync(xlsxPath)).toBe(true)

    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.readFile(xlsxPath)
    expect(workbook.worksheets.map((ws) => ws.name)).toEqual([
      'Courses',
      'Classrooms',
      'Students',
      'DailySlots',
    ])
    const coursesSheet = workbook.getWorksheet('Courses')!
    expect(coursesSheet.rowCount).toBe(4) // 1 header + 3 assignments
    expect(coursesSheet.getRow(1).getCell(1).font?.bold).toBe(true)
  })

  it('builds scoped exports for single course, classroom attendance roster, and single student', async () => {
    const schedule = sampleSchedule()

    const courseTables = service.buildScopedTables(schedule, {
      scope: 'course',
      targetId: 'CourseCode_01',
      classrooms,
      language: 'tr',
    })
    expect(courseTables).toHaveLength(2)
    expect(courseTables[0].rows).toHaveLength(2) // split across Classroom_01 & Classroom_02
    expect(courseTables[1].rows).toHaveLength(3) // 3 students seated in CourseCode_01
    expect(courseTables[1].headers).toContain('İmza')

    const roomTables = service.buildScopedTables(schedule, {
      scope: 'classroom',
      targetId: 'Classroom_01',
      classrooms,
    })
    expect(roomTables[0].rows).toHaveLength(2) // 2 exams in Classroom_01
    expect(roomTables[1].rows).toHaveLength(4) // 2 + 2 seated students

    const studentTables = service.buildScopedTables(schedule, {
      scope: 'student',
      targetId: 'Std_ID_001',
      classrooms,
    })
    expect(studentTables).toHaveLength(1)
    expect(studentTables[0].rows).toHaveLength(2)

    const singleCsvPath = path.join(tempRoot, 'student-001.csv')
    const written = await service.exportDetailedCsv(schedule, singleCsvPath, {
      scope: 'student',
      targetId: 'Std_ID_001',
      classrooms,
    })
    expect(written).toEqual([singleCsvPath])
    expect(readFileSync(singleCsvPath, 'utf8')).toContain('Std_ID_001')

    const detailedXlsx = path.join(tempRoot, 'full-detailed.xlsx')
    await service.exportDetailedExcel(schedule, detailedXlsx, {
      scope: 'full',
      classrooms,
    })
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.readFile(detailedXlsx)
    expect(wb.worksheets.map((ws) => ws.name)).toEqual([
      'Summary',
      'Courses',
      'Classrooms',
      'Students',
      'DailySlots',
      'ClassroomRosters',
    ])
  })
})

describe('ExportService.buildPrintableHtml [D2-6]', () => {
  const service = new ExportService()

  it('includes every exam of the schedule and institution metadata', () => {
    const settings = cloneAppSettings(DEFAULT_APP_SETTINGS)
    settings.system.institutionName = 'Test University'
    settings.system.examTermTitle = 'Spring Finals'
    const html = service.buildPrintableHtml(sampleSchedule(), { classrooms, settings })

    expect(html).toContain('<!DOCTYPE html>')
    expect(html).toContain('Test University')
    expect(html).toContain('Spring Finals')
    expect(html).toContain('CourseCode_01')
    expect(html).toContain('CourseCode_02')
    expect(html).toContain('Classroom_01')
    expect(html).toContain('Classroom_02')
    expect(html).toContain('Std_ID_001')
    expect(html).toContain('page-break')
  })

  it('renders dedicated proctor roster pages for the rosters scope', () => {
    const html = service.buildDetailedPrintableHtml(sampleSchedule(), {
      scope: 'rosters',
      classrooms,
      language: 'tr',
    })
    expect(html).toContain('Sınıf Yoklama ve Oturma Listeleri')
    expect(html).toContain('İmza')
    expect(html).toContain('Std_ID_004')
  })
})
