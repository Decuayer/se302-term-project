/**
 * @file ExportService.ts
 * @module core/export
 *
 * Responsibility: Writes a generated schedule (either the complete timetable or any
 * scoped perspective: Courses, Classrooms, Students, DailySlots, single course/room/student,
 * or proctor attendance rosters) to CSV, styled Excel (.xlsx) and printable HTML (turned
 * into PDF by the main process with webContents.printToPDF).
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
  name: string
  headers: string[]
  rows: string[][]
}

export interface ExportContextOptions {
  /** Imported classrooms with capacities (including rooms with 0 exams). */
  classrooms?: readonly ClassroomDto[]
  /** All imported student IDs (including students with 0 exams). */
  studentIds?: readonly string[]
  /** User settings controlling CSV delimiter, BOM, headers, dates, signature columns. */
  settings?: AppSettings
  /** UI language for headings and labels ('en' | 'tr'). */
  language?: 'en' | 'tr'
}

export interface ScopedExportOptions extends ExportContextOptions {
  scope: ExportScope
  targetId?: string
  dayIndex?: number
}

const naturalCompare = new Intl.Collator('en', { numeric: true }).compare

interface ExportLabels {
  dayPrefix: (dayNumber: number, dateStr: string | null) => string
  extraSlot: (n: number) => string
  course: string
  day: string
  timeSlot: string
  classroom: string
  capacity: string
  studentCount: string
  occupancy: string
  studentId: string
  seatNumber: string
  signature: string
  studentList: string
  examCount: string
  totalStudents: string
  summary: string
  metric: string
  value: string
  institution: string
  term: string
  generatedAt: string
  examPeriod: string
  totalExams: string
  activeClassrooms: string
  activeStudents: string
  daysAndSlots: (d: number, s: number) => string
  freeSlot: string
  noExams: string
  proctorRosterTitle: string
  studentScheduleTitle: string
  courseDetailTitle: string
  classroomDetailTitle: string
  dailyMatrixTitle: string
  fullScheduleTitle: string
}

const LABELS: Record<'en' | 'tr', ExportLabels> = {
  en: {
    dayPrefix: (n, date) => (date ? `Day ${n} (${date})` : `Day ${n}`),
    extraSlot: (n) => `Extra slot ${n}`,
    course: 'Course',
    day: 'Day',
    timeSlot: 'Time Slot',
    classroom: 'Classroom',
    capacity: 'Capacity',
    studentCount: 'Students',
    occupancy: 'Occupancy',
    studentId: 'Student ID',
    seatNumber: 'Seat #',
    signature: 'Signature',
    studentList: 'Seated Students',
    examCount: 'Exams',
    totalStudents: 'Total Seated',
    summary: 'Summary',
    metric: 'Metric',
    value: 'Value',
    institution: 'Institution',
    term: 'Exam Term',
    generatedAt: 'Generated At',
    examPeriod: 'Exam Period',
    totalExams: 'Total Assignments',
    activeClassrooms: 'Classrooms Used',
    activeStudents: 'Scheduled Students',
    daysAndSlots: (d, s) => `${d} days × ${s} slots/day`,
    freeSlot: 'Free',
    noExams: 'No exams scheduled.',
    proctorRosterTitle: 'Classroom Attendance & Seating Rosters',
    studentScheduleTitle: 'Personal Exam Timetable',
    courseDetailTitle: 'Course Exam & Classroom Roster',
    classroomDetailTitle: 'Classroom Schedule & Attendance Lists',
    dailyMatrixTitle: 'Daily Exam Slot Matrix',
    fullScheduleTitle: 'Master Exam Schedule',
  },
  tr: {
    dayPrefix: (n, date) => (date ? `${n}. Gün (${date})` : `${n}. Gün`),
    extraSlot: (n) => `Ek oturum ${n}`,
    course: 'Ders',
    day: 'Gün',
    timeSlot: 'Oturum',
    classroom: 'Sınıf',
    capacity: 'Kapasite',
    studentCount: 'Öğrenci Sayısı',
    occupancy: 'Doluluk',
    studentId: 'Öğrenci No',
    seatNumber: 'Sıra No',
    signature: 'İmza',
    studentList: 'Sınava Giren Öğrenciler',
    examCount: 'Sınav Sayısı',
    totalStudents: 'Toplam Öğrenci',
    summary: 'Özet',
    metric: 'Bilgi',
    value: 'Değer',
    institution: 'Kurum',
    term: 'Sınav Dönemi',
    generatedAt: 'Oluşturulma Tarihi',
    examPeriod: 'Sınav Dönemi Boyutu',
    totalExams: 'Toplam Sınav Ataması',
    activeClassrooms: 'Kullanılan Sınıf',
    activeStudents: 'Sınavı Olan Öğrenci',
    daysAndSlots: (d, s) => `${d} gün × günde ${s} oturum`,
    freeSlot: 'Boş',
    noExams: 'Planlanmış sınav bulunmamaktadır.',
    proctorRosterTitle: 'Sınıf Yoklama ve Oturma Listeleri',
    studentScheduleTitle: 'Kişisel Sınav Programı',
    courseDetailTitle: 'Ders Sınavı ve Sınıf Dağılımı',
    classroomDetailTitle: 'Sınıf Sınav Programı ve Yoklama Listeleri',
    dailyMatrixTitle: 'Günlük Sınav Oturum Matrisi',
    fullScheduleTitle: 'Genel Sınav Çizelgesi',
  },
}

const EXTRA_SLOT_RE = /^Extra slot (\d+)$/

function formatSlot(
  slotIndex: number,
  timeLabel: string | undefined,
  lang: 'en' | 'tr',
  slotLabels: readonly string[],
): string {
  const raw = timeLabel?.trim() || getSlotLabel(slotIndex, slotLabels)
  const extra = EXTRA_SLOT_RE.exec(raw)
  return extra && lang === 'tr' ? LABELS.tr.extraSlot(Number(extra[1])) : raw
}

function escapeCsvCell(value: string, delimiter: string): string {
  const needsQuotes =
    value.includes(delimiter) || value.includes('"') || value.includes('\n') || value.includes('\r')
  if (!needsQuotes) return value
  return `"${value.replaceAll('"', '""')}"`
}

export function serializeCsv(
  table: ExportTable,
  options: { delimiter?: ',' | ';'; includeBom?: boolean } = {},
): string {
  const delimiter = options.delimiter ?? ','
  const includeBom = options.includeBom ?? true
  const lines = [table.headers, ...table.rows].map((row) =>
    row.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter),
  )
  const body = `${lines.join('\r\n')}\r\n`
  return includeBom ? `\uFEFF${body}` : body
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function safeSheetName(name: string, used: Set<string>): string {
  // Excel sheet names: <= 31 chars, no \ / ? * [ ] :
  const base = name.replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Sheet'
  let candidate = base
  let suffix = 2
  while (used.has(candidate)) {
    const tag = `_${suffix++}`
    candidate = `${base.slice(0, 31 - tag.length)}${tag}`
  }
  used.add(candidate)
  return candidate
}

function sortAssignments(assignments: readonly ExamAssignment[]): ExamAssignment[] {
  return [...assignments].sort(
    (a, b) =>
      a.timeSlot.dayIndex - b.timeSlot.dayIndex ||
      a.timeSlot.slotIndex - b.timeSlot.slotIndex ||
      naturalCompare(a.courseId, b.courseId) ||
      naturalCompare(a.classroomId, b.classroomId),
  )
}

export class ExportService {
  /**
   * Converts the schedule into the four core tables shared by every export format (D2-5):
   * Courses, Classrooms, Students, and DailySlots.
   */
  buildTables(schedule: Schedule, options: ExportContextOptions = {}): ExportTable[] {
    const lang = options.language ?? 'en'
    const settings = options.settings ?? DEFAULT_APP_SETTINGS
    const L = LABELS[lang]
    const capacities = new Map(
      (options.classrooms ?? []).map((room) => [room.classroomId, room.capacity]),
    )
    const dayLabel = (dayIndex: number) =>
      L.dayPrefix(
        dayIndex + 1,
        formatExamDayDate(dayIndex, settings.period.startDate, settings.period.skipWeekends, lang),
      )
    const slotText = (slotIndex: number, carried?: string) =>
      formatSlot(slotIndex, carried, lang, settings.period.slotLabels)

    const sorted = sortAssignments(schedule.assignments)

    // 1. Courses table
    const courseRows = [...sorted]
      .sort(
        (a, b) =>
          naturalCompare(a.courseId, b.courseId) ||
          a.timeSlot.dayIndex - b.timeSlot.dayIndex ||
          a.timeSlot.slotIndex - b.timeSlot.slotIndex ||
          naturalCompare(a.classroomId, b.classroomId),
      )
      .map((exam) => {
        const cap = capacities.get(exam.classroomId)
        const occ = cap ? `${Math.round((exam.studentIds.length / cap) * 100)}%` : '—'
        return [
          exam.courseId,
          dayLabel(exam.timeSlot.dayIndex),
          slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
          exam.classroomId,
          String(exam.studentIds.length),
          cap !== undefined ? String(cap) : '—',
          occ,
        ]
      })

    // 2. Classrooms table
    const classroomRows = [...sorted]
      .sort(
        (a, b) =>
          naturalCompare(a.classroomId, b.classroomId) ||
          a.timeSlot.dayIndex - b.timeSlot.dayIndex ||
          a.timeSlot.slotIndex - b.timeSlot.slotIndex,
      )
      .map((exam) => {
        const cap = capacities.get(exam.classroomId)
        const occ = cap ? `${exam.studentIds.length} / ${cap}` : String(exam.studentIds.length)
        return [
          exam.classroomId,
          cap !== undefined ? String(cap) : '—',
          dayLabel(exam.timeSlot.dayIndex),
          slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
          exam.courseId,
          occ,
        ]
      })

    // 3. Students table
    const studentEntries: {
      studentId: string
      dayIndex: number
      slotIndex: number
      timeLabel: string
      courseId: string
      classroomId: string
      seatNumber: number
    }[] = []
    for (const exam of sorted) {
      const seated = [...exam.studentIds].sort(naturalCompare)
      seated.forEach((studentId, index) => {
        studentEntries.push({
          studentId,
          dayIndex: exam.timeSlot.dayIndex,
          slotIndex: exam.timeSlot.slotIndex,
          timeLabel: exam.timeSlot.timeLabel,
          courseId: exam.courseId,
          classroomId: exam.classroomId,
          seatNumber: index + 1,
        })
      })
    }
    studentEntries.sort(
      (a, b) =>
        naturalCompare(a.studentId, b.studentId) ||
        a.dayIndex - b.dayIndex ||
        a.slotIndex - b.slotIndex ||
        naturalCompare(a.courseId, b.courseId),
    )
    const studentRows = studentEntries.map((entry) => [
      entry.studentId,
      dayLabel(entry.dayIndex),
      slotText(entry.slotIndex, entry.timeLabel),
      entry.courseId,
      entry.classroomId,
      String(entry.seatNumber),
    ])

    // 4. DailySlots table
    const dailyRows = sorted.map((exam) => {
      const cap = capacities.get(exam.classroomId)
      return [
        dayLabel(exam.timeSlot.dayIndex),
        slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
        exam.courseId,
        exam.classroomId,
        String(exam.studentIds.length),
        cap !== undefined ? String(cap) : '—',
      ]
    })

    return [
      {
        name: 'Courses',
        headers: [
          L.course,
          L.day,
          L.timeSlot,
          L.classroom,
          L.studentCount,
          L.capacity,
          L.occupancy,
        ],
        rows: courseRows,
      },
      {
        name: 'Classrooms',
        headers: [L.classroom, L.capacity, L.day, L.timeSlot, L.course, L.occupancy],
        rows: classroomRows,
      },
      {
        name: 'Students',
        headers: [L.studentId, L.day, L.timeSlot, L.course, L.classroom, L.seatNumber],
        rows: studentRows,
      },
      {
        name: 'DailySlots',
        headers: [L.day, L.timeSlot, L.course, L.classroom, L.studentCount, L.capacity],
        rows: dailyRows,
      },
    ]
  }

  /**
   * Builds detailed tables tailored to any requested ExportScope (full package, single course
   * with per-classroom student rosters, single classroom with proctor sign-in lists, single
   * student personal schedule, daily slots, or all proctor attendance rosters).
   */
  buildScopedTables(schedule: Schedule, options: ScopedExportOptions): ExportTable[] {
    const lang = options.language ?? 'en'
    const settings = options.settings ?? DEFAULT_APP_SETTINGS
    const L = LABELS[lang]
    const capacities = new Map(
      (options.classrooms ?? []).map((room) => [room.classroomId, room.capacity]),
    )
    const dayLabel = (dayIndex: number) =>
      L.dayPrefix(
        dayIndex + 1,
        formatExamDayDate(dayIndex, settings.period.startDate, settings.period.skipWeekends, lang),
      )
    const slotText = (slotIndex: number, carried?: string) =>
      formatSlot(slotIndex, carried, lang, settings.period.slotLabels)
    const includeSig = settings.export.includeSignatureColumn
    const sorted = sortAssignments(schedule.assignments)

    const buildRosterTable = (
      name: string,
      assignments: readonly ExamAssignment[],
    ): ExportTable => {
      const headers = [L.day, L.timeSlot, L.classroom, L.course, L.seatNumber, L.studentId]
      if (includeSig) headers.push(L.signature)
      const rows: string[][] = []
      for (const exam of sortAssignments(assignments)) {
        const seated = [...exam.studentIds].sort(naturalCompare)
        seated.forEach((studentId, index) => {
          const row = [
            dayLabel(exam.timeSlot.dayIndex),
            slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
            exam.classroomId,
            exam.courseId,
            String(index + 1),
            studentId,
          ]
          if (includeSig) row.push('')
          rows.push(row)
        })
      }
      return { name, headers, rows }
    }

    switch (options.scope) {
      case 'full': {
        const core = this.buildTables(schedule, options)
        const activeRooms = new Set(schedule.assignments.map((a) => a.classroomId)).size
        const activeStudents = new Set(schedule.assignments.flatMap((a) => a.studentIds)).size
        const summaryTable: ExportTable = {
          name: 'Summary',
          headers: [L.metric, L.value],
          rows: [
            [L.institution, settings.system.institutionName],
            [L.term, settings.system.examTermTitle],
            [L.generatedAt, new Date().toISOString().slice(0, 16).replace('T', ' ')],
            [L.examPeriod, L.daysAndSlots(schedule.daysCount, schedule.slotsPerDay)],
            [L.totalExams, String(schedule.assignments.length)],
            [L.activeClassrooms, String(activeRooms)],
            [L.activeStudents, String(activeStudents)],
          ],
        }
        const tables = [summaryTable, ...core]
        if (settings.export.includeStudentRostersInFullExport) {
          tables.push(buildRosterTable('ClassroomRosters', sorted))
        }
        return tables
      }
      case 'courses': {
        const [coursesTable] = this.buildTables(schedule, options)
        const detailedCourses: ExportTable = {
          name: 'Courses',
          headers: [...coursesTable.headers, L.studentList],
          rows: [...sorted]
            .sort(
              (a, b) =>
                naturalCompare(a.courseId, b.courseId) ||
                naturalCompare(a.classroomId, b.classroomId),
            )
            .map((exam) => {
              const cap = capacities.get(exam.classroomId)
              const occ = cap ? `${Math.round((exam.studentIds.length / cap) * 100)}%` : '—'
              return [
                exam.courseId,
                dayLabel(exam.timeSlot.dayIndex),
                slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
                exam.classroomId,
                String(exam.studentIds.length),
                cap !== undefined ? String(cap) : '—',
                occ,
                [...exam.studentIds].sort(naturalCompare).join(', '),
              ]
            }),
        }
        return [detailedCourses, buildRosterTable('CourseRosters', sorted)]
      }
      case 'course': {
        const courseId = options.targetId ?? ''
        const parts = sortAssignments(schedule.getExamsByCourse(courseId))
        const overview: ExportTable = {
          name: `${courseId || 'Course'}_Overview`,
          headers: [
            L.course,
            L.day,
            L.timeSlot,
            L.classroom,
            L.studentCount,
            L.capacity,
            L.occupancy,
          ],
          rows: parts.map((exam) => {
            const cap = capacities.get(exam.classroomId)
            const occ = cap ? `${Math.round((exam.studentIds.length / cap) * 100)}%` : '—'
            return [
              exam.courseId,
              dayLabel(exam.timeSlot.dayIndex),
              slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
              exam.classroomId,
              String(exam.studentIds.length),
              cap !== undefined ? String(cap) : '—',
              occ,
            ]
          }),
        }
        const roster = buildRosterTable(`${courseId || 'Course'}_Students`, parts)
        return [overview, roster]
      }
      case 'classrooms': {
        const [, classroomsTable] = this.buildTables(schedule, options)
        const allRoomIds = new Set<string>([
          ...(options.classrooms ?? []).map((r) => r.classroomId),
          ...schedule.assignments.map((a) => a.classroomId),
        ])
        const summaryRows = [...allRoomIds].sort(naturalCompare).map((roomId) => {
          const exams = schedule.getExamsByClassroom(roomId)
          const cap = capacities.get(roomId)
          const totalSeated = exams.reduce((sum, e) => sum + e.studentIds.length, 0)
          return [
            roomId,
            cap !== undefined ? String(cap) : '—',
            String(exams.length),
            String(totalSeated),
          ]
        })
        const roomSummary: ExportTable = {
          name: 'ClassroomSummary',
          headers: [L.classroom, L.capacity, L.examCount, L.totalStudents],
          rows: summaryRows,
        }
        return [roomSummary, classroomsTable, buildRosterTable('ClassroomRosters', sorted)]
      }
      case 'classroom': {
        const roomId = options.targetId ?? ''
        const exams = sortAssignments(schedule.getExamsByClassroom(roomId))
        const cap = capacities.get(roomId)
        const scheduleTable: ExportTable = {
          name: `${roomId || 'Classroom'}_Schedule`,
          headers: [
            L.classroom,
            L.capacity,
            L.day,
            L.timeSlot,
            L.course,
            L.studentCount,
            L.occupancy,
          ],
          rows: exams.map((exam) => [
            exam.classroomId,
            cap !== undefined ? String(cap) : '—',
            dayLabel(exam.timeSlot.dayIndex),
            slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
            exam.courseId,
            String(exam.studentIds.length),
            cap !== undefined ? `${Math.round((exam.studentIds.length / cap) * 100)}%` : '—',
          ]),
        }
        const roster = buildRosterTable(`${roomId || 'Classroom'}_Attendance`, exams)
        return [scheduleTable, roster]
      }
      case 'students': {
        const [, , studentsTable] = this.buildTables(schedule, options)
        return [studentsTable]
      }
      case 'student': {
        const studentId = options.targetId ?? ''
        const exams = sortAssignments(schedule.getExamsByStudent(studentId))
        const rows = exams.map((exam) => {
          const seatNumber = [...exam.studentIds].sort(naturalCompare).indexOf(studentId) + 1
          return [
            studentId,
            dayLabel(exam.timeSlot.dayIndex),
            slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
            exam.courseId,
            exam.classroomId,
            seatNumber > 0 ? String(seatNumber) : '—',
          ]
        })
        return [
          {
            name: `${studentId || 'Student'}_Schedule`,
            headers: [L.studentId, L.day, L.timeSlot, L.course, L.classroom, L.seatNumber],
            rows,
          },
        ]
      }
      case 'daily': {
        const filtered =
          options.dayIndex !== undefined
            ? sorted.filter((exam) => exam.timeSlot.dayIndex === options.dayIndex)
            : sorted
        const rows = filtered.map((exam) => {
          const cap = capacities.get(exam.classroomId)
          return [
            dayLabel(exam.timeSlot.dayIndex),
            slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel),
            exam.courseId,
            exam.classroomId,
            String(exam.studentIds.length),
            cap !== undefined ? String(cap) : '—',
          ]
        })
        return [
          {
            name: options.dayIndex !== undefined ? `Day_${options.dayIndex + 1}` : 'DailySlots',
            headers: [L.day, L.timeSlot, L.course, L.classroom, L.studentCount, L.capacity],
            rows,
          },
        ]
      }
      case 'rosters': {
        return [buildRosterTable('ClassroomRosters', sorted)]
      }
    }
  }

  /**
   * Writes one CSV file per table into `outputDir` (D2-5).
   * @returns the paths of the written files
   */
  async exportCsv(
    schedule: Schedule,
    outputDir: string,
    options: ExportContextOptions = {},
  ): Promise<string[]> {
    const tables = this.buildTables(schedule, options)
    return this.writeCsvTables(tables, outputDir, options.settings)
  }

  /** Writes scoped export tables to CSV file(s): single file if 1 table, or folder if multiple. */
  async exportDetailedCsv(
    schedule: Schedule,
    targetPath: string,
    options: ScopedExportOptions,
  ): Promise<string[]> {
    const tables = this.buildScopedTables(schedule, options)
    const settings = options.settings ?? DEFAULT_APP_SETTINGS
    if (tables.length === 1 && targetPath.toLowerCase().endsWith('.csv')) {
      mkdirSync(path.dirname(targetPath), { recursive: true })
      writeFileSync(
        targetPath,
        serializeCsv(tables[0], {
          delimiter: settings.export.csvDelimiter,
          includeBom: settings.export.csvIncludeBom,
        }),
        'utf8',
      )
      return [targetPath]
    }
    return this.writeCsvTables(tables, targetPath, settings)
  }

  private writeCsvTables(
    tables: readonly ExportTable[],
    outputDir: string,
    settings: AppSettings = DEFAULT_APP_SETTINGS,
  ): string[] {
    mkdirSync(outputDir, { recursive: true })
    const written: string[] = []
    for (const table of tables) {
      const safeName = table.name.replace(/[^a-zA-Z0-9_-]/g, '_')
      const filePath = path.join(outputDir, `${safeName}.csv`)
      writeFileSync(
        filePath,
        serializeCsv(table, {
          delimiter: settings.export.csvDelimiter,
          includeBom: settings.export.csvIncludeBom,
        }),
        'utf8',
      )
      written.push(filePath)
    }
    return written
  }

  /** Writes a single styled .xlsx workbook with one sheet per table (D2-5). */
  async exportExcel(
    schedule: Schedule,
    filePath: string,
    options: ExportContextOptions = {},
  ): Promise<void> {
    const tables = this.buildTables(schedule, options)
    await this.writeExcelTables(tables, filePath)
  }

  /** Writes a styled .xlsx workbook for any ExportScope. */
  async exportDetailedExcel(
    schedule: Schedule,
    filePath: string,
    options: ScopedExportOptions,
  ): Promise<void> {
    const tables = this.buildScopedTables(schedule, options)
    await this.writeExcelTables(tables, filePath)
  }

  private async writeExcelTables(tables: readonly ExportTable[], filePath: string): Promise<void> {
    mkdirSync(path.dirname(filePath), { recursive: true })
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'Exam Scheduler (SE302 Team 11)'
    workbook.created = new Date()

    const usedNames = new Set<string>()
    for (const table of tables) {
      const sheetName = safeSheetName(table.name, usedNames)
      const sheet = workbook.addWorksheet(sheetName, {
        views: [{ state: 'frozen', ySplit: 1 }],
      })

      const headerRow = sheet.addRow(table.headers)
      headerRow.height = 24
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF003460' } }
        cell.alignment = { vertical: 'middle', horizontal: 'left' }
        cell.border = {
          bottom: { style: 'medium', color: { argb: 'FFFF6900' } },
        }
      })

      table.rows.forEach((rowData, rowIndex) => {
        const row = sheet.addRow(rowData)
        const fillArgb = rowIndex % 2 === 1 ? 'FFF4F7FB' : 'FFFFFFFF'
        row.eachCell((cell) => {
          cell.font = { size: 10, color: { argb: 'FF0F172A' } }
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillArgb } }
          cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
          cell.border = {
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          }
        })
      })

      if (table.headers.length > 0) {
        sheet.autoFilter = {
          from: { row: 1, column: 1 },
          to: { row: 1, column: table.headers.length },
        }
      }

      // Auto-fit column widths bounded cleanly
      table.headers.forEach((header, colIdx) => {
        let maxLen = header.length + 2
        for (const row of table.rows) {
          const val = row[colIdx] ?? ''
          maxLen = Math.max(maxLen, Math.min(val.length + 2, 52))
        }
        sheet.getColumn(colIdx + 1).width = Math.max(12, maxLen)
      })
    }

    await workbook.xlsx.writeFile(filePath)
  }

  /**
   * Builds a self-contained HTML document for PDF printing (D2-6).
   * The main process loads it in a hidden window and calls printToPDF (see exportHandlers).
   */
  buildPrintableHtml(schedule: Schedule, options: ExportContextOptions = {}): string {
    return this.buildDetailedPrintableHtml(schedule, { ...options, scope: 'full' })
  }

  /** Builds a richly formatted, print-ready HTML document for any ExportScope. */
  buildDetailedPrintableHtml(schedule: Schedule, options: ScopedExportOptions): string {
    const lang = options.language ?? 'en'
    const settings = options.settings ?? DEFAULT_APP_SETTINGS
    const L = LABELS[lang]
    const capacities = new Map(
      (options.classrooms ?? []).map((room) => [room.classroomId, room.capacity]),
    )
    const dayLabel = (dayIndex: number) =>
      L.dayPrefix(
        dayIndex + 1,
        formatExamDayDate(dayIndex, settings.period.startDate, settings.period.skipWeekends, lang),
      )
    const slotText = (slotIndex: number, carried?: string) =>
      formatSlot(slotIndex, carried, lang, settings.period.slotLabels)
    const generatedDate = new Date().toISOString().slice(0, 16).replace('T', ' ')

    const titleMap: Record<ExportScope, string> = {
      full: L.fullScheduleTitle,
      courses: L.courseDetailTitle,
      course: `${L.courseDetailTitle}${options.targetId ? ` — ${options.targetId}` : ''}`,
      classrooms: L.classroomDetailTitle,
      classroom: `${L.classroomDetailTitle}${options.targetId ? ` — ${options.targetId}` : ''}`,
      students: L.studentScheduleTitle,
      student: `${L.studentScheduleTitle}${options.targetId ? ` — ${options.targetId}` : ''}`,
      daily: L.dailyMatrixTitle,
      rosters: L.proctorRosterTitle,
    }
    const docTitle = titleMap[options.scope]

    const sections: string[] = []

    const renderTableHtml = (heading: string, table: ExportTable, pageBreak = false): string => {
      const thead = table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')
      const tbody =
        table.rows.length === 0
          ? `<tr><td colspan="${table.headers.length}" class="empty">${escapeHtml(L.noExams)}</td></tr>`
          : table.rows
              .map(
                (row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`,
              )
              .join('')
      return `<section class="section${pageBreak ? ' page-break' : ''}">
        <h2>${escapeHtml(heading)}</h2>
        <table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>
      </section>`
    }

    const renderRosterSheets = (assignments: readonly ExamAssignment[]): void => {
      const includeSig = settings.export.includeSignatureColumn
      for (const exam of sortAssignments(assignments)) {
        const cap = capacities.get(exam.classroomId)
        const seated = [...exam.studentIds].sort(naturalCompare)
        const headers = [L.seatNumber, L.studentId]
        if (includeSig) headers.push(L.signature)
        const rows = seated.map((sid, idx) => {
          const r = [String(idx + 1), sid]
          if (includeSig) r.push('')
          return r
        })
        const meta = `${dayLabel(exam.timeSlot.dayIndex)} · ${slotText(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel)} · ${exam.classroomId} (${seated.length}${cap !== undefined ? ` / ${cap}` : ''})`
        sections.push(
          renderTableHtml(
            `${exam.courseId} — ${meta}`,
            { name: `${exam.courseId}_${exam.classroomId}`, headers, rows },
            true,
          ),
        )
      }
    }

    if (options.scope === 'full' || options.scope === 'daily') {
      const visibleDays =
        options.scope === 'daily' && options.dayIndex !== undefined
          ? [options.dayIndex]
          : Array.from({ length: schedule.daysCount }, (_, d) => d)
      const headCols = visibleDays.map((d) => `<th>${escapeHtml(dayLabel(d))}</th>`).join('')
      const bodyRows = Array.from({ length: schedule.slotsPerDay }, (_, s) => {
        const carried = schedule.assignments.find((a) => a.timeSlot.slotIndex === s)?.timeSlot
          .timeLabel
        const cells = visibleDays
          .map((d) => {
            const exams = schedule.getExamsByDayAndSlot(d, s)
            if (exams.length === 0) return `<td class="free">${escapeHtml(L.freeSlot)}</td>`
            return `<td>${exams
              .map(
                (e) =>
                  `<div class="card"><strong>${escapeHtml(e.courseId)}</strong><span>${escapeHtml(e.classroomId)} · ${e.studentIds.length}</span></div>`,
              )
              .join('')}</td>`
          })
          .join('')
        return `<tr><th>${escapeHtml(slotText(s, carried))}</th>${cells}</tr>`
      }).join('')
      sections.push(`<section class="section">
        <h2>${escapeHtml(L.dailyMatrixTitle)}</h2>
        <table class="matrix"><thead><tr><th>${escapeHtml(L.timeSlot)}</th>${headCols}</tr></thead><tbody>${bodyRows}</tbody></table>
      </section>`)
    }

    if (options.scope === 'rosters') {
      renderRosterSheets(schedule.assignments)
    } else if (options.scope === 'course') {
      const parts = sortAssignments(schedule.getExamsByCourse(options.targetId ?? ''))
      const tables = this.buildScopedTables(schedule, options)
      sections.push(renderTableHtml(docTitle, tables[0], false))
      renderRosterSheets(parts)
    } else if (options.scope === 'classroom') {
      const exams = sortAssignments(schedule.getExamsByClassroom(options.targetId ?? ''))
      const tables = this.buildScopedTables(schedule, options)
      sections.push(renderTableHtml(docTitle, tables[0], false))
      renderRosterSheets(exams)
    } else if (options.scope === 'full') {
      const coreTables = this.buildTables(schedule, options)
      for (const table of coreTables) {
        if (table.name === 'DailySlots') continue
        sections.push(renderTableHtml(table.name, table, true))
      }
      if (settings.export.includeStudentRostersInFullExport) {
        renderRosterSheets(schedule.assignments)
      }
    } else if (options.scope !== 'daily') {
      const tables = this.buildScopedTables(schedule, options)
      tables.forEach((table, index) => {
        sections.push(renderTableHtml(table.name, table, index > 0))
      })
    }

    return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(docTitle)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; padding: 24px; font-size: 11px; line-height: 1.4; }
  header { border-bottom: 3px solid #ff6900; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
  header .brand { color: #003460; font-weight: 700; font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; }
  header h1 { margin: 4px 0 2px; color: #003460; font-size: 20px; }
  header .meta { color: #475569; font-size: 11px; text-align: right; }
  .section { margin-bottom: 20px; }
  .page-break { break-before: page; page-break-before: always; }
  h2 { color: #003460; font-size: 14px; margin: 0 0 8px; border-left: 4px solid #ff6900; padding-left: 8px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; vertical-align: top; }
  thead th { background: #003460; color: #ffffff; font-weight: 600; }
  tbody tr:nth-child(even) { background: #f8fafc; }
  tbody th { background: #eef4ff; color: #003460; font-weight: 600; white-space: nowrap; }
  td.free, td.empty { color: #94a3b8; font-style: italic; }
  .card { background: #eef4ff; border-left: 3px solid #003460; padding: 3px 5px; margin-bottom: 4px; border-radius: 3px; }
  .card strong { display: block; color: #003460; }
  .card span { color: #334155; font-size: 10px; }
  @media print {
    body { padding: 0; }
    tr { break-inside: avoid; }
  }
</style>
</head>
<body>
  <header>
    <div>
      <div class="brand">${escapeHtml(settings.system.institutionName)}</div>
      <h1>${escapeHtml(docTitle)}</h1>
      <div>${escapeHtml(settings.system.examTermTitle)}</div>
    </div>
    <div class="meta">
      <div>${escapeHtml(L.examPeriod)}: ${escapeHtml(L.daysAndSlots(schedule.daysCount, schedule.slotsPerDay))}</div>
      <div>${escapeHtml(L.generatedAt)}: ${escapeHtml(generatedDate)}</div>
    </div>
  </header>
  ${sections.join('\n')}
</body>
</html>`
  }
}
