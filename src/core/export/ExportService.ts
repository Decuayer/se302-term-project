import { scheduleDate } from '../config/examPeriod'
/**
 * @file ExportService.ts
 * @module core/export
 *
 * Responsibility: Writes a generated schedule to CSV, Excel (.xlsx) and printable
 * HTML (turned into PDF by the main process with webContents.printToPDF).
 * Supports both the four core SRS perspectives (Courses, Classrooms, Students,
 * DailySlots) and scoped exports triggered from the Dashboard, result views, and
 * Entity Detail Drawer (single course, single classroom attendance roster, single
 * student timetable, single day matrix, and proctor rosters).
 *
 * Owner: Mehmet Çağan Karataş (Data Parsing & I/O) - D2-5, D2-6
 * References: SRS FR-10..FR-13 (views mirrored in exports)
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import ExcelJS from 'exceljs'
import type { ClassroomDto, ExportScope } from '../../shared/ipcTypes'
import { getSlotLabel } from '../config/defaults'
import { DEFAULT_APP_SETTINGS, formatExamDayDate, type AppSettings } from '../config/settings'
import type { ExamAssignment } from '../models/ExamAssignment'
import type { Schedule } from '../models/Schedule'

/** A flat table ready to be written as CSV or as an Excel sheet. */
export interface ExportTable {
  /** Sheet/file identifier (core: Courses, Classrooms, Students, DailySlots; or scoped sheet names). */
  name: string
  /** Optional display title shown in Excel/PDF section headers. */
  title?: string
  headers: string[]
  rows: string[][]
}

/** Optional metadata and user settings passed by exportHandlers for scoped exports. */
export interface DetailedExportOptions {
  scope?: ExportScope
  /** Target courseId, classroomId, or studentId for single-entity scopes. */
  targetId?: string
  /** 0-based day index for single-day daily matrix export. */
  dayIndex?: number
  language?: 'tr' | 'en'
  /** Full imported classroom list with real capacities (D-07). */
  classrooms?: readonly ClassroomDto[]
  /** Full imported student list, including students with no exams (D-07). */
  studentIds?: readonly string[]
  /** Persisted user settings (institution/term headers, slot labels, startDate, CSV delimiter/BOM, signature column). */
  settings?: AppSettings
}

const TEXT = {
  en: {
    day: (n: number) => `Day ${n}`,
    extraSlot: (n: string) => `Extra slot ${n}`,
    course: 'Course',
    dayCol: 'Day',
    time: 'Time',
    classroom: 'Classroom',
    capacity: 'Capacity',
    students: 'Students',
    student: 'Student ID',
    seat: 'Seat',
    signature: 'Signature',
    none: 'No exams',
    free: 'Free',
    item: 'Item',
    value: 'Value',
    institution: 'Institution',
    term: 'Exam term',
    generated: 'Generated',
    period: 'Exam period',
    periodValue: (d: number, s: number) => `${d} days x ${s} slots`,
    exams: 'Exams',
    roomsUsed: 'Classrooms used',
    studentsWithExams: 'Students with exams',
    documentTitle: 'Exam schedule',
    sections: {
      Summary: 'Summary',
      Courses: 'Exams by course',
      Classrooms: 'Exams by classroom',
      Students: 'Exams by student',
      DailySlots: 'Daily schedule',
      Rosters: 'Seating lists',
      Matrix: 'Day / slot overview',
    } as Record<string, string>,
    studentList: 'students',
    attendance: 'attendance sheet',
  },
  tr: {
    day: (n: number) => `${n}. gün`,
    extraSlot: (n: string) => `Ek oturum ${n}`,
    course: 'Ders',
    dayCol: 'Gün',
    time: 'Saat',
    classroom: 'Sınıf',
    capacity: 'Kapasite',
    students: 'Öğrenci sayısı',
    student: 'Öğrenci No',
    seat: 'Sıra',
    signature: 'İmza',
    none: 'Sınavı yok',
    free: 'Boş',
    item: 'Bilgi',
    value: 'Değer',
    institution: 'Kurum',
    term: 'Sınav dönemi',
    generated: 'Oluşturulma',
    period: 'Sınav süresi',
    periodValue: (d: number, s: number) => `${d} gün x ${s} oturum`,
    exams: 'Sınav sayısı',
    roomsUsed: 'Kullanılan sınıf',
    studentsWithExams: 'Sınavı olan öğrenci',
    documentTitle: 'Sınav programı',
    sections: {
      Summary: 'Özet',
      Courses: 'Derslere göre sınavlar',
      Classrooms: 'Sınıflara göre sınavlar',
      Students: 'Öğrencilere göre sınavlar',
      DailySlots: 'Günlük program',
      Rosters: 'Oturma listeleri',
      Matrix: 'Gün / oturum tablosu',
    } as Record<string, string>,
    studentList: 'öğrenci listesi',
    attendance: 'yoklama listesi',
  },
}

type Text = (typeof TEXT)['en']

const compareIds = new Intl.Collator('en', { numeric: true }).compare

function byTime(a: ExamAssignment, b: ExamAssignment): number {
  return (
    a.timeSlot.dayIndex - b.timeSlot.dayIndex ||
    a.timeSlot.slotIndex - b.timeSlot.slotIndex ||
    compareIds(a.courseId, b.courseId) ||
    compareIds(a.classroomId, b.classroomId)
  )
}

// shared labels and lookups for one export
class TableContext {
  readonly text: Text
  readonly settings: AppSettings
  readonly exams: ExamAssignment[]
  readonly language: 'tr' | 'en'
  private readonly dateLabels: string[]
  private readonly capacities: Map<string, number>

  constructor(
    readonly schedule: Schedule,
    readonly options: DetailedExportOptions = {},
  ) {
    this.language = options.language ?? 'en'
    this.text = TEXT[this.language]
    this.dateLabels =
      schedule.period?.dates.map((_, index) => scheduleDate(schedule, index, this.language)) ?? []
    this.settings = options.settings ?? DEFAULT_APP_SETTINGS
    this.capacities = new Map((options.classrooms ?? []).map((r) => [r.classroomId, r.capacity]))
    this.exams = [...schedule.assignments].sort(byTime)
  }

  day(dayIndex: number): string {
    if (this.schedule.period) return this.dateLabels[dayIndex] ?? '—'
    const { startDate, skipWeekends } = this.settings.period
    const date = formatExamDayDate(dayIndex, startDate, skipWeekends, this.language)
    const label = this.text.day(dayIndex + 1)
    return date ? `${label} (${date})` : label
  }

  slot(slotIndex: number, carried?: string): string {
    const label =
      carried?.trim() ||
      getSlotLabel(slotIndex, this.schedule.period?.slotLabels ?? this.settings.period.slotLabels)
    const extra = /^Extra slot (\d+)$/.exec(label)
    return extra ? this.text.extraSlot(extra[1]) : label
  }

  capacity(classroomId: string): string {
    const value = this.capacities.get(classroomId)
    return value === undefined ? '' : String(value)
  }

  classroomIds(): string[] {
    const ids = new Set(this.capacities.keys())
    for (const exam of this.schedule.assignments) ids.add(exam.classroomId)
    return [...ids].sort(compareIds)
  }

  studentIds(): string[] {
    const ids = new Set(this.options.studentIds ?? [])
    for (const exam of this.schedule.assignments) exam.studentIds.forEach((id) => ids.add(id))
    return [...ids].sort(compareIds)
  }
}

function seatNumber(exam: ExamAssignment, studentId: string): number {
  return [...exam.studentIds].sort(compareIds).indexOf(studentId) + 1
}

function coursesTable(ctx: TableContext, exams = ctx.exams, name = 'Courses'): ExportTable {
  const t = ctx.text
  const sorted = [...exams].sort((a, b) => compareIds(a.courseId, b.courseId) || byTime(a, b))
  return {
    name,
    headers: [t.course, t.dayCol, t.time, t.classroom, t.students, t.capacity],
    rows: sorted.map((exam) => [
      exam.courseId,
      ctx.day(exam.timeSlot.dayIndex),
      ctx.slot(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
      exam.classroomId,
      String(exam.studentIds.length),
      ctx.capacity(exam.classroomId),
    ]),
  }
}

function classroomsTable(
  ctx: TableContext,
  roomIds = ctx.classroomIds(),
  name = 'Classrooms',
): ExportTable {
  const t = ctx.text
  const rows: string[][] = []
  for (const roomId of roomIds) {
    const exams = ctx.exams.filter((exam) => exam.classroomId === roomId)
    if (exams.length === 0) {
      rows.push([roomId, ctx.capacity(roomId), '', '', t.none, ''])
      continue
    }
    for (const exam of exams) {
      rows.push([
        roomId,
        ctx.capacity(roomId),
        ctx.day(exam.timeSlot.dayIndex),
        ctx.slot(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
        exam.courseId,
        String(exam.studentIds.length),
      ])
    }
  }
  return {
    name,
    headers: [t.classroom, t.capacity, t.dayCol, t.time, t.course, t.students],
    rows,
  }
}

function studentsTable(
  ctx: TableContext,
  studentIds = ctx.studentIds(),
  name = 'Students',
): ExportTable {
  const t = ctx.text
  const rows: string[][] = []
  const examsOf = new Map<string, ExamAssignment[]>()
  for (const exam of ctx.exams) {
    for (const id of exam.studentIds) {
      const list = examsOf.get(id) ?? []
      list.push(exam)
      examsOf.set(id, list)
    }
  }
  for (const studentId of studentIds) {
    const exams = examsOf.get(studentId) ?? []
    if (exams.length === 0) {
      rows.push([studentId, '', '', t.none, '', ''])
      continue
    }
    for (const exam of exams) {
      rows.push([
        studentId,
        ctx.day(exam.timeSlot.dayIndex),
        ctx.slot(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
        exam.courseId,
        exam.classroomId,
        String(seatNumber(exam, studentId)),
      ])
    }
  }
  return {
    name,
    headers: [t.student, t.dayCol, t.time, t.course, t.classroom, t.seat],
    rows,
  }
}

function dailyTable(ctx: TableContext, dayIndex?: number): ExportTable {
  const t = ctx.text
  const rows: string[][] = []
  const days = dayIndex === undefined ? [...Array(ctx.schedule.daysCount).keys()] : [dayIndex]
  for (const day of days) {
    for (let slot = 0; slot < ctx.schedule.slotsPerDay; slot++) {
      const exams = ctx.exams.filter(
        (exam) => exam.timeSlot.dayIndex === day && exam.timeSlot.slotIndex === slot,
      )
      if (exams.length === 0) {
        rows.push([ctx.day(day), ctx.slot(slot), t.free, '', ''])
        continue
      }
      for (const exam of exams) {
        rows.push([
          ctx.day(day),
          ctx.slot(slot, exam.timeSlot.timeLabel),
          exam.courseId,
          exam.classroomId,
          String(exam.studentIds.length),
        ])
      }
    }
  }
  return {
    name:
      dayIndex === undefined
        ? 'DailySlots'
        : (ctx.schedule.period?.dates[dayIndex] ?? `Day_${dayIndex + 1}`),
    headers: [t.dayCol, t.time, t.course, t.classroom, t.students],
    rows,
  }
}

function rosterTable(ctx: TableContext, exams: ExamAssignment[], name: string): ExportTable {
  const t = ctx.text
  const withSignature = ctx.settings.export.includeSignatureColumn
  const headers = [t.dayCol, t.time, t.classroom, t.course, t.seat, t.student]
  if (withSignature) headers.push(t.signature)
  const rows: string[][] = []
  for (const exam of [...exams].sort(byTime)) {
    const seated = [...exam.studentIds].sort(compareIds)
    seated.forEach((studentId, index) => {
      const row = [
        ctx.day(exam.timeSlot.dayIndex),
        ctx.slot(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
        exam.classroomId,
        exam.courseId,
        String(index + 1),
        studentId,
      ]
      if (withSignature) row.push('')
      rows.push(row)
    })
  }
  return { name, headers, rows }
}

function summaryTable(ctx: TableContext): ExportTable {
  const t = ctx.text
  const { schedule, settings } = ctx
  const rooms = new Set(schedule.assignments.map((exam) => exam.classroomId))
  const students = new Set(schedule.assignments.flatMap((exam) => exam.studentIds))
  return {
    name: 'Summary',
    headers: [t.item, t.value],
    rows: [
      [t.institution, settings.system.institutionName],
      [t.term, settings.system.examTermTitle],
      [t.generated, formatTimestamp(new Date())],
      [
        t.period,
        (schedule.period ? ctx.day(0) + ' – ' + ctx.day(schedule.daysCount - 1) + ' · ' : '') +
          t.periodValue(schedule.daysCount, schedule.slotsPerDay),
      ],
      [t.exams, String(schedule.assignments.length)],
      [t.roomsUsed, String(rooms.size)],
      [t.studentsWithExams, String(students.size)],
    ],
  }
}

function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function csvCell(value: string, delimiter: string): string {
  return /["\r\n]/.test(value) || value.includes(delimiter)
    ? `"${value.replaceAll('"', '""')}"`
    : value
}

// RFC 4180 CSV, optional BOM
export function toCsv(table: ExportTable, delimiter: ',' | ';' = ',', bom = true): string {
  let text = bom ? '\uFEFF' : ''
  for (const row of [table.headers, ...table.rows]) {
    text += row.map((cell) => csvCell(cell, delimiter)).join(delimiter) + '\r\n'
  }
  return text
}

function fileName(name: string): string {
  return name.replace(/[^\w-]+/g, '_') || 'table'
}

// Excel sheet names: max 31 chars, unique
function sheetName(name: string, used: Set<string>): string {
  const clean = name.replaceAll(/[:\\/?*[\]]/g, '-') || 'Sheet'
  let result = clean.slice(0, 31)
  let counter = 1
  while (used.has(result)) {
    counter++
    const suffix = ` (${counter})`
    result = clean.slice(0, 31 - suffix.length) + suffix
  }
  used.add(result)
  return result
}

function writeCsvFile(filePath: string, table: ExportTable, settings: AppSettings): void {
  const { csvDelimiter, csvIncludeBom } = settings.export
  writeFileSync(filePath, toCsv(table, csvDelimiter, csvIncludeBom), 'utf8')
}

function writeCsvDirectory(dir: string, tables: ExportTable[], settings: AppSettings): string[] {
  mkdirSync(dir, { recursive: true })
  return tables.map((table) => {
    const filePath = path.join(dir, `${fileName(table.name)}.csv`)
    writeCsvFile(filePath, table, settings)
    return filePath
  })
}

async function writeWorkbook(
  filePath: string,
  tables: ExportTable[],
  settings: AppSettings,
): Promise<void> {
  mkdirSync(path.dirname(filePath), { recursive: true })
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'SE302 Exam Scheduler'
  workbook.company = settings.system.institutionName
  workbook.title = settings.system.examTermTitle
  const used = new Set<string>()
  for (const table of tables) {
    const sheet = workbook.addWorksheet(sheetName(table.name, used), {
      views: [{ state: 'frozen', ySplit: 1 }],
    })
    sheet.addRow(table.headers)
    sheet.addRows(table.rows)
    const header = sheet.getRow(1)
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } }
    if (table.headers.length > 0) {
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: table.headers.length },
      }
    }
    table.headers.forEach((title, index) => {
      const longest = Math.max(title.length, ...table.rows.map((row) => (row[index] ?? '').length))
      sheet.getColumn(index + 1).width = Math.min(Math.max(longest + 2, 10), 50)
    })
  }
  await workbook.xlsx.writeFile(filePath)
}

// slots as rows, days as columns; a cell lists every exam held in that slot
function matrixTables(ctx: TableContext): ExportTable[] {
  const days = Array.from({ length: ctx.schedule.daysCount }, (_, i) => i)
  // Match the compact print view so long exam periods stay legible on A4.
  const width = ctx.schedule.period ? 5 : Math.max(1, days.length)
  return Array.from({ length: Math.ceil(days.length / width) }, (_, i) =>
    matrixTable(ctx, days.slice(i * width, (i + 1) * width)),
  )
}
function matrixTable(ctx: TableContext, days: number[]): ExportTable {
  const rows: string[][] = []
  for (let slot = 0; slot < ctx.schedule.slotsPerDay; slot++) {
    const cells = days.map((day) =>
      ctx.exams
        .filter((exam) => exam.timeSlot.dayIndex === day && exam.timeSlot.slotIndex === slot)
        .map((exam) => `${exam.courseId} (${exam.classroomId})`)
        .join('\n'),
    )
    rows.push([ctx.slot(slot), ...cells])
  }
  return { name: 'Matrix', headers: [ctx.text.time, ...days.map((day) => ctx.day(day))], rows }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function sectionTitle(ctx: TableContext, name: string): string {
  const t = ctx.text
  const known = t.sections[name]
  if (known) return known
  const day = /^Day_(\d+)$/.exec(name)
  if (day) return ctx.day(Number(day[1]) - 1)
  if (name.endsWith('_Students')) return `${name.slice(0, -9)} – ${t.studentList}`
  if (name.endsWith('_Attendance')) return `${name.slice(0, -11)} – ${t.attendance}`
  return name
}

const PRINT_CSS = `
@page { size: A4; margin: 14mm 12mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; font-size: 10pt; color: #111; }
header { border-bottom: 2px solid #1f4e79; padding-bottom: 6px; margin-bottom: 12px; }
header h1 { margin: 0; font-size: 16pt; color: #1f4e79; }
header p { margin: 2px 0 0; color: #444; }
section + section { break-before: page; }
h2 { font-size: 12pt; margin: 0 0 6px; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
th { background: #1f4e79; color: #fff; text-align: left; }
th, td { border: 1px solid #999; padding: 3px 5px; }
tr { break-inside: avoid; }
tbody tr:nth-child(even) td { background: #f2f5f9; }
td.sign { width: 30%; height: 22px; }
table.matrix { overflow-wrap: anywhere; table-layout: fixed; font-size: 8pt; }
table.matrix th:first-child { width: 12%; }
table.matrix td { vertical-align: top; height: 28px; }
`

function renderHtml(ctx: TableContext, tables: ExportTable[]): string {
  const t = ctx.text
  const { institutionName, examTermTitle } = ctx.settings.system
  const subtitle = [examTermTitle, `${t.generated}: ${formatTimestamp(new Date())}`]
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('')
  const sections = tables.map((table) => {
    const signColumn = table.headers.indexOf(t.signature)
    const head = table.headers.map((title) => `<th>${escapeHtml(title)}</th>`).join('')
    const body = table.rows.length
      ? table.rows
          .map((row) => {
            const cells = row.map((cell, index) =>
              index === signColumn
                ? '<td class="sign"></td>'
                : `<td>${escapeHtml(cell).replaceAll('\n', '<br>')}</td>`,
            )
            return `<tr>${cells.join('')}</tr>`
          })
          .join('\n')
      : `<tr><td colspan="${table.headers.length}">${escapeHtml(t.none)}</td></tr>`
    return `<section>
<h2>${escapeHtml(sectionTitle(ctx, table.name))}</h2>
<table${table.name === 'Matrix' ? ' class="matrix"' : ''}><thead><tr>${head}</tr></thead>
<tbody>
${body}
</tbody></table>
</section>`
  })
  const title = institutionName || t.documentTitle
  return `<!DOCTYPE html>
<html lang="${ctx.language}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(`${t.documentTitle} – ${title}`)}</title>
<style>${PRINT_CSS}</style>
</head>
<body>
<header><h1>${escapeHtml(title)}</h1>${subtitle}</header>
${sections.join('\n')}
</body>
</html>
`
}

export class ExportService {
  /**
   * Converts the schedule into the four core tables shared by every export format:
   * Courses, Classrooms, Students, and DailySlots.
   */
  buildTables(schedule: Schedule, options?: DetailedExportOptions): ExportTable[] {
    const ctx = new TableContext(schedule, options)
    return [coursesTable(ctx), classroomsTable(ctx), studentsTable(ctx), dailyTable(ctx)]
  }

  /**
   * Builds tables for a specific UI export scope (`full`, `courses`, `course`, `classrooms`,
   * `classroom`, `students`, `student`, `daily`, `rosters`).
   *
   * Used by `exportHandlers` for scoped export buttons across Dashboard, views, and EntityDetailDrawer.
   */
  buildScopedTables(schedule: Schedule, options: DetailedExportOptions): ExportTable[] {
    const ctx = new TableContext(schedule, options)
    const id = options.targetId ?? ''
    switch (options.scope ?? 'full') {
      case 'full': {
        const tables = [summaryTable(ctx), ...this.buildTables(schedule, options)]
        if (ctx.settings.export.includeStudentRostersInFullExport) {
          tables.push(rosterTable(ctx, ctx.exams, 'Rosters'))
        }
        return tables
      }
      case 'courses':
        return [coursesTable(ctx)]
      case 'course': {
        const exams = schedule.getExamsByCourse(id)
        return [coursesTable(ctx, exams, id), rosterTable(ctx, exams, `${id}_Students`)]
      }
      case 'classrooms':
        return [classroomsTable(ctx)]
      case 'classroom': {
        const exams = schedule.getExamsByClassroom(id)
        return [classroomsTable(ctx, [id], id), rosterTable(ctx, exams, `${id}_Attendance`)]
      }
      case 'students':
        return [studentsTable(ctx)]
      case 'student':
        return [studentsTable(ctx, [id], id)]
      case 'daily':
        return [dailyTable(ctx, options.dayIndex)]
      case 'rosters':
        return [rosterTable(ctx, ctx.exams, 'Rosters')]
    }
  }

  /**
   * Writes one CSV file per core table into `outputDir`.
   * @returns the paths of the written files
   */
  async exportCsv(
    schedule: Schedule,
    outputDir: string,
    options?: DetailedExportOptions,
  ): Promise<string[]> {
    const settings = options?.settings ?? DEFAULT_APP_SETTINGS
    return writeCsvDirectory(outputDir, this.buildTables(schedule, options), settings)
  }

  /**
   * Writes CSV output for a scoped export request.
   * Single-table scopes write directly to `targetPath` (a `.csv` file); multi-table scopes write
   * one `.csv` per table into `targetPath` (a directory).
   * @returns the paths of all written CSV files
   */
  async exportDetailedCsv(
    schedule: Schedule,
    targetPath: string,
    options: DetailedExportOptions,
  ): Promise<string[]> {
    const tables = this.buildScopedTables(schedule, options)
    const settings = options.settings ?? DEFAULT_APP_SETTINGS
    const isFile = path.extname(targetPath).toLowerCase() === '.csv'
    if (!isFile || tables.length > 1) return writeCsvDirectory(targetPath, tables, settings)
    mkdirSync(path.dirname(targetPath), { recursive: true })
    writeCsvFile(targetPath, tables[0], settings)
    return [targetPath]
  }

  /** Writes a single .xlsx workbook with one sheet per core table. */
  async exportExcel(
    schedule: Schedule,
    filePath: string,
    options?: DetailedExportOptions,
  ): Promise<void> {
    const settings = options?.settings ?? DEFAULT_APP_SETTINGS
    await writeWorkbook(filePath, this.buildTables(schedule, options), settings)
  }

  /** Writes a single .xlsx workbook for a scoped export request. */
  async exportDetailedExcel(
    schedule: Schedule,
    filePath: string,
    options: DetailedExportOptions,
  ): Promise<void> {
    const settings = options.settings ?? DEFAULT_APP_SETTINGS
    await writeWorkbook(filePath, this.buildScopedTables(schedule, options), settings)
  }

  /**
   * Builds a self-contained HTML document for PDF printing of the full schedule.
   * The main process loads it in a hidden BrowserWindow and calls `webContents.printToPDF`.
   */
  buildPrintableHtml(schedule: Schedule, options?: DetailedExportOptions): string {
    const ctx = new TableContext(schedule, options)
    return renderHtml(ctx, [
      summaryTable(ctx),
      ...matrixTables(ctx),
      ...this.buildTables(schedule, options),
    ])
  }

  /**
   * Builds a self-contained printable HTML document for any scoped export request
   * (e.g. single classroom sign-in sheet with signature lines, single student personal schedule,
   * single course breakdown, daily matrix, or full schedule package).
   */
  buildScopedPrintableHtml(schedule: Schedule, options: DetailedExportOptions): string {
    const ctx = new TableContext(schedule, options)
    const tables = this.buildScopedTables(schedule, options)
    if ((options.scope ?? 'full') === 'full') tables.splice(1, 0, ...matrixTables(ctx))
    return renderHtml(ctx, tables)
  }
}
