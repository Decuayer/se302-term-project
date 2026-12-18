/**
 * Unit tests for ExportService.
 * Owner: Mehmet Çağan Karataş - D2-5, D2-6
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
import { afterAll, describe, expect, it } from 'vitest'
import { getSlotLabel } from '../../../src/core/config/defaults'
import { DEFAULT_APP_SETTINGS, cloneAppSettings } from '../../../src/core/config/settings'
import { ExportService, toCsv } from '../../../src/core/export/ExportService'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { TimeSlot } from '../../../src/core/models/TimeSlot'

const tempDir = mkdtempSync(join(tmpdir(), 'export-test-'))
afterAll(() => rmSync(tempDir, { recursive: true, force: true }))

const CLASSROOMS = [
  { classroomId: 'Classroom_01', capacity: 40 },
  { classroomId: 'Classroom_02', capacity: 30 },
  { classroomId: 'Classroom_03', capacity: 25 },
]
const STUDENTS = ['Std_ID_001', 'Std_ID_002', 'Std_ID_003', 'Std_ID_010']

// 2 days x 2 slots; CourseCode_02 is split across two rooms (D-04)
function makeSchedule(): Schedule {
  return new Schedule(2, 2, [
    new ExamAssignment('CourseCode_02', 'Classroom_02', new TimeSlot(1, 0, '09:00-11:00'), [
      'Std_ID_003',
    ]),
    new ExamAssignment('CourseCode_01', 'Classroom_01', new TimeSlot(0, 0, '09:00-11:00'), [
      'Std_ID_002',
      'Std_ID_001',
    ]),
    new ExamAssignment('CourseCode_02', 'Classroom_01', new TimeSlot(1, 0, '09:00-11:00'), [
      'Std_ID_002',
    ]),
  ])
}

const service = new ExportService()
const baseOptions = { classrooms: CLASSROOMS, studentIds: STUDENTS }

function table(tables: { name: string }[], name: string) {
  const found = tables.find((t) => t.name === name)
  expect(found, `table ${name}`).toBeDefined()
  return found as ReturnType<ExportService['buildTables']>[number]
}

describe('ExportService.buildTables [D2-5]', () => {
  it('builds Courses, Classrooms, Students and DailySlots tables', () => {
    const tables = service.buildTables(makeSchedule(), baseOptions)
    expect(tables.map((t) => t.name)).toEqual(['Courses', 'Classrooms', 'Students', 'DailySlots'])

    const courses = table(tables, 'Courses')
    expect(courses.headers).toEqual(['Course', 'Day', 'Time', 'Classroom', 'Students', 'Capacity'])
    expect(courses.rows).toEqual([
      ['CourseCode_01', 'Day 1', '09:00-11:00', 'Classroom_01', '2', '40'],
      ['CourseCode_02', 'Day 2', '09:00-11:00', 'Classroom_01', '1', '40'],
      ['CourseCode_02', 'Day 2', '09:00-11:00', 'Classroom_02', '1', '30'],
    ])
  })

  it('lists classrooms and students without exams', () => {
    const tables = service.buildTables(makeSchedule(), baseOptions)
    expect(table(tables, 'Classrooms').rows.at(-1)).toEqual([
      'Classroom_03',
      '25',
      '',
      '',
      'No exams',
      '',
    ])
    const students = table(tables, 'Students').rows
    expect(students.map((row) => row[0])).toEqual([
      'Std_ID_001',
      'Std_ID_002',
      'Std_ID_002',
      'Std_ID_003',
      'Std_ID_010',
    ])
    expect(students.at(-1)).toEqual(['Std_ID_010', '', '', 'No exams', '', ''])
  })

  it('gives seat numbers in ID order inside each classroom', () => {
    const students = table(service.buildTables(makeSchedule(), baseOptions), 'Students').rows
    expect(students[0]).toEqual([
      'Std_ID_001',
      'Day 1',
      '09:00-11:00',
      'CourseCode_01',
      'Classroom_01',
      '1',
    ])
    expect(students[1][5]).toBe('2')
  })

  it('shows every day and slot in DailySlots, marking empty slots as free', () => {
    const daily = table(service.buildTables(makeSchedule(), baseOptions), 'DailySlots')
    expect(daily.rows).toHaveLength(5)
    expect(daily.rows[1]).toEqual(['Day 1', getSlotLabel(1), 'Free', '', ''])
  })

  it('works without classrooms or student lists', () => {
    const tables = service.buildTables(makeSchedule())
    expect(table(tables, 'Courses').rows[0][5]).toBe('')
    expect(table(tables, 'Classrooms').rows.map((row) => row[0])).toEqual([
      'Classroom_01',
      'Classroom_01',
      'Classroom_02',
    ])
  })

  it('uses Turkish labels, translated extra slots and calendar dates from the settings', () => {
    const settings = cloneAppSettings()
    settings.period.startDate = '2027-01-04'
    const schedule = new Schedule(1, 6, [
      new ExamAssignment('CourseCode_01', 'Classroom_01', new TimeSlot(0, 5, ''), ['Std_ID_001']),
    ])
    const [courses] = service.buildTables(schedule, { language: 'tr', settings })
    expect(courses.headers[0]).toBe('Ders')
    expect(courses.rows[0][1]).toMatch(/^1\. gün \(04 Oca 2027\)$/)
    expect(courses.rows[0][2]).toBe('Ek oturum 6')
  })
})

describe('ExportService.buildScopedTables [D2-5]', () => {
  it('builds the full package with a summary and optional rosters', () => {
    const full = service.buildScopedTables(makeSchedule(), { ...baseOptions, scope: 'full' })
    expect(full.map((t) => t.name)).toEqual([
      'Summary',
      'Courses',
      'Classrooms',
      'Students',
      'DailySlots',
      'Rosters',
    ])
    const summary = table(full, 'Summary').rows
    expect(summary[0]).toEqual(['Institution', DEFAULT_APP_SETTINGS.system.institutionName])
    expect(summary.slice(3)).toEqual([
      ['Exam period', '2 days x 2 slots'],
      ['Exams', '3'],
      ['Classrooms used', '2'],
      ['Students with exams', '3'],
    ])

    const settings = cloneAppSettings()
    settings.export.includeStudentRostersInFullExport = false
    const withoutRosters = service.buildScopedTables(makeSchedule(), { scope: 'full', settings })
    expect(withoutRosters.map((t) => t.name)).not.toContain('Rosters')
  })

  it('builds a single course with its seated students per classroom', () => {
    const [overview, roster] = service.buildScopedTables(makeSchedule(), {
      ...baseOptions,
      scope: 'course',
      targetId: 'CourseCode_02',
    })
    expect(overview.rows.map((row) => row[3])).toEqual(['Classroom_01', 'Classroom_02'])
    expect(roster.name).toBe('CourseCode_02_Students')
    expect(roster.rows.map((row) => [row[2], row[5]])).toEqual([
      ['Classroom_01', 'Std_ID_002'],
      ['Classroom_02', 'Std_ID_003'],
    ])
  })

  it('builds a classroom attendance sheet with or without the signature column', () => {
    const scoped = { ...baseOptions, scope: 'classroom' as const, targetId: 'Classroom_01' }
    const [rooms, roster] = service.buildScopedTables(makeSchedule(), scoped)
    expect(rooms.rows).toHaveLength(2)
    expect(roster.headers.at(-1)).toBe('Signature')
    expect(roster.rows[0]).toEqual([
      'Day 1',
      '09:00-11:00',
      'Classroom_01',
      'CourseCode_01',
      '1',
      'Std_ID_001',
      '',
    ])

    const settings = cloneAppSettings()
    settings.export.includeSignatureColumn = false
    const [, noSignature] = service.buildScopedTables(makeSchedule(), { ...scoped, settings })
    expect(noSignature.headers).not.toContain('Signature')
    expect(noSignature.rows[0]).toHaveLength(6)
  })

  it('builds a single student timetable, a single day and the rosters', () => {
    const [student] = service.buildScopedTables(makeSchedule(), {
      scope: 'student',
      targetId: 'Std_ID_002',
    })
    expect(student.rows.map((row) => row[3])).toEqual(['CourseCode_01', 'CourseCode_02'])

    const [day] = service.buildScopedTables(makeSchedule(), { scope: 'daily', dayIndex: 1 })
    expect(day.name).toBe('Day_2')
    expect(day.rows.every((row) => row[0] === 'Day 2')).toBe(true)

    const [rosters] = service.buildScopedTables(makeSchedule(), { scope: 'rosters' })
    expect(rosters.rows).toHaveLength(4)
  })

  it('returns one table for the list scopes', () => {
    for (const scope of ['courses', 'classrooms', 'students'] as const) {
      expect(service.buildScopedTables(makeSchedule(), { scope })).toHaveLength(1)
    }
  })
})

describe('CSV export [D2-5]', () => {
  it('quotes cells by RFC 4180 and adds a BOM by default', () => {
    const csv = toCsv({
      name: 'T',
      headers: ['a', 'b'],
      rows: [
        ['x,y', 'say "hi"'],
        ['line\nbreak', 'ok'],
      ],
    })
    expect(csv).toBe('\uFEFFa,b\r\n"x,y","say ""hi"""\r\n"line\nbreak",ok\r\n')
  })

  it('supports a semicolon delimiter without a BOM', () => {
    const csv = toCsv({ name: 'T', headers: ['a', 'b'], rows: [['x;y', 'x,y']] }, ';', false)
    expect(csv).toBe('a;b\r\n"x;y";x,y\r\n')
  })

  it('writes one CSV file per core table', async () => {
    const dir = join(tempDir, 'csv-core')
    const files = await service.exportCsv(makeSchedule(), dir, baseOptions)
    expect(readdirSync(dir).sort()).toEqual([
      'Classrooms.csv',
      'Courses.csv',
      'DailySlots.csv',
      'Students.csv',
    ])
    const courses = readFileSync(files[0], 'utf8')
    expect(courses.startsWith('\uFEFFCourse,Day,Time,Classroom,Students,Capacity\r\n')).toBe(true)
  })

  it('writes a single-table scope to one file and a multi-table scope to a folder', async () => {
    const single = join(tempDir, 'student.csv')
    expect(
      await service.exportDetailedCsv(makeSchedule(), single, {
        scope: 'student',
        targetId: 'Std_ID_001',
      }),
    ).toEqual([single])
    expect(readFileSync(single, 'utf8')).toContain('Std_ID_001,Day 1')

    const settings = cloneAppSettings()
    settings.export.csvDelimiter = ';'
    settings.export.csvIncludeBom = false
    const folder = join(tempDir, 'course-folder')
    const files = await service.exportDetailedCsv(makeSchedule(), folder, {
      scope: 'course',
      targetId: 'CourseCode_01',
      settings,
    })
    expect(files).toHaveLength(2)
    expect(readFileSync(files[0], 'utf8').startsWith('Course;Day;Time')).toBe(true)
  })
})

describe('Excel export [D2-5]', () => {
  async function readWorkbook(filePath: string): Promise<ExcelJS.Workbook> {
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.readFile(filePath)
    return workbook
  }

  it('writes one formatted sheet per table', async () => {
    const filePath = join(tempDir, 'schedule.xlsx')
    await service.exportExcel(makeSchedule(), filePath, baseOptions)
    const workbook = await readWorkbook(filePath)
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      'Courses',
      'Classrooms',
      'Students',
      'DailySlots',
    ])
    const sheet = workbook.getWorksheet('Courses')
    expect(sheet?.getRow(1).getCell(1).value).toBe('Course')
    expect(sheet?.getRow(1).font?.bold).toBe(true)
    expect(sheet?.getRow(2).getCell(1).value).toBe('CourseCode_01')
    expect(sheet?.rowCount).toBe(4)
    expect(sheet?.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 })
  })

  it('keeps sheet names short and unique for long IDs', async () => {
    const longId = 'Course_with_a_really_long_identifier'
    const schedule = new Schedule(1, 1, [
      new ExamAssignment(longId, 'Classroom_01', new TimeSlot(0, 0, '09:00'), ['Std_ID_001']),
    ])
    const filePath = join(tempDir, 'long.xlsx')
    await service.exportDetailedExcel(schedule, filePath, { scope: 'course', targetId: longId })
    const names = (await readWorkbook(filePath)).worksheets.map((sheet) => sheet.name)
    expect(names).toHaveLength(2)
    expect(new Set(names).size).toBe(2)
    expect(names.every((name) => name.length <= 31)).toBe(true)
  })
})

describe('Printable HTML for PDF [D2-6]', () => {
  it('includes every exam of the schedule with print CSS and a header', () => {
    const html = service.buildPrintableHtml(makeSchedule(), baseOptions)
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true)
    expect(html).toContain('@page { size: A4;')
    expect(html).toContain(`<h1>${DEFAULT_APP_SETTINGS.system.institutionName}</h1>`)
    expect(html).toContain('<h2>Exams by course</h2>')
    expect(html).toContain('<h2>Daily schedule</h2>')
    const courseRows = html.match(/<tr><td>CourseCode_0\d<\/td>/g) ?? []
    expect(courseRows).toHaveLength(3)
  })

  it('escapes values so IDs cannot break the HTML', () => {
    const schedule = new Schedule(1, 1, [
      new ExamAssignment('<b>C&1</b>', 'Room "A"', new TimeSlot(0, 0, '09:00'), ['S1']),
    ])
    const html = service.buildPrintableHtml(schedule)
    expect(html).toContain('&lt;b&gt;C&amp;1&lt;/b&gt;')
    expect(html).toContain('Room &quot;A&quot;')
    expect(html).not.toContain('<b>C&1</b>')
  })

  it('renders a classroom attendance sheet with an empty signature cell', () => {
    const html = service.buildScopedPrintableHtml(makeSchedule(), {
      ...baseOptions,
      scope: 'classroom',
      targetId: 'Classroom_01',
    })
    expect(html).toContain('<h2>Classroom_01 – attendance sheet</h2>')
    expect(html).toContain('<th>Signature</th>')
    expect(html.match(/<td class="sign"><\/td>/g)).toHaveLength(3)
  })

  it('renders single students, courses and days in Turkish', () => {
    const student = service.buildScopedPrintableHtml(makeSchedule(), {
      scope: 'student',
      targetId: 'Std_ID_010',
      studentIds: STUDENTS,
      language: 'tr',
    })
    expect(student).toContain('<html lang="tr">')
    expect(student).toContain('<h2>Std_ID_010</h2>')
    expect(student).toContain('Sınavı yok')

    const course = service.buildScopedPrintableHtml(makeSchedule(), {
      scope: 'course',
      targetId: 'CourseCode_02',
      language: 'tr',
    })
    expect(course).toContain('<h2>CourseCode_02 – öğrenci listesi</h2>')

    const day = service.buildScopedPrintableHtml(makeSchedule(), { scope: 'daily', dayIndex: 1 })
    expect(day).toContain('<h2>Day 2</h2>')
  })

  it('adds a day / slot matrix to the full PDF', () => {
    const html = service.buildScopedPrintableHtml(makeSchedule(), { ...baseOptions, scope: 'full' })
    expect(html).toContain('<h2>Day / slot overview</h2>')
    expect(html).toContain(
      '<table class="matrix"><thead><tr><th>Time</th><th>Day 1</th><th>Day 2</th>',
    )
    expect(html).toContain('<td>CourseCode_02 (Classroom_01)<br>CourseCode_02 (Classroom_02)</td>')
    expect(html.indexOf('Day / slot overview')).toBeLessThan(html.indexOf('Exams by course'))
    expect(service.buildPrintableHtml(makeSchedule())).toContain('class="matrix"')

    const student = service.buildScopedPrintableHtml(makeSchedule(), {
      scope: 'student',
      targetId: 'Std_ID_001',
    })
    expect(student).not.toContain('class="matrix"')
  })

  it('shows a placeholder row for an empty table', () => {
    const html = service.buildScopedPrintableHtml(new Schedule(1, 1, []), { scope: 'courses' })
    expect(html).toContain('<td colspan="6">No exams</td>')
  })
})
