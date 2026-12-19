/**
 * @file CsvParserService.ts
 * @module core/parser
 *
 * Responsibility: Reads the four input files (SRS Section 5) and turns them into
 * domain models. Runs in the Electron main process; never in the renderer.
 *
 * Input formats (see data/ for samples):
 *   - AllStudents:   heading line, then one student ID per line ("Std_ID_001")
 *   - AllCourses:    heading line, then one course code per line ("CourseCode_01")
 *   - AllClassroomsAndTheirCapacities: heading line (contains ';'), then "Classroom_01;40"
 *     (values may carry trailing whitespace, e.g. "Classroom_02;40 ")
 *   - AllAttendanceLists: repeated blocks of
 *       CourseCode_01
 *       ['Std_ID_170', 'Std_ID_077', ...]
 *       <blank line>
 *
 * Owner: Mehmet Çağan Karataş (Data Parsing & I/O) - D2-1, D2-2, D2-3
 * References: uml.png (CsvParserService), SRS FR-01..FR-04, Sec. 5
 */
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import type { ImportIssueCode, ImportIssueDto, InputCategory } from '../../shared/ipcTypes'
import { Classroom } from '../models/Classroom'
import { Course } from '../models/Course'
import { Student } from '../models/Student'
import { ParseError } from './ParseError'

/** Course code -> registered student IDs, as read from AllAttendanceLists. */
export type AttendanceMap = Map<string, string[]>

// a single identifier such as Std_ID_001 or CourseCode_01
const ID_PATTERN = /^[^\s,;'"[\]]+$/
// Campus identifiers may contain a space. Student list tokenization remains unchanged.
export const COURSE_CODE = /^\p{L}+ *\d+[\p{L}\d._-]*$/u
export const ROOM_ID = /^[^\s,;'"[\]]+(?: +[^\s,;'"[\]]+)*$/
const isCourse = (value: string) => ID_PATTERN.test(value) || COURSE_CODE.test(value)

// quoted entries stay whole, others split on , ; or spaces
const LIST_ENTRY = /'[^']*'|"[^"]*"|[^\s,;'"]+/g

function splitListEntries(inner: string): string[] {
  return inner.match(LIST_ENTRY) ?? []
}

// also handles BOM and old Mac (CR only) line endings
export function splitLines(content: string): string[] {
  return content.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)
}

// "Std_ID_017" -> "Std_ID_#"
function idShape(text: string): string {
  return text.replace(/\d+/g, '#')
}

function isHeading(first: string, next: NumberedLine[]): boolean {
  if (/\s/.test(first)) return true
  if (next.length === 0) return false
  const shape = idShape(next[0].text)
  return next.every((line) => idShape(line.text) === shape) && idShape(first) !== shape
}

interface NumberedLine {
  lineNumber: number
  text: string
}

export class CsvParserService {
  /** Warnings (e.g. duplicate IDs) of the last parse; reset at the start of every parse. */
  private warnings: ImportIssueDto[] = []

  /** Returns the warnings of the last parse and clears them. */
  consumeWarnings(): ImportIssueDto[] {
    const result = this.warnings
    this.warnings = []
    return result
  }

  /**
   * FR-01: parse AllStudents.
   * @param filePath absolute path of the selected file
   * @returns one Student per non-empty line after the heading
   * @throws ParseError when the file is empty or unreadable
   */
  parseStudents(filePath: string): Student[] {
    return this.parseIdList(filePath, 'students', 'student ID').map((id) => new Student(id))
  }

  /**
   * FR-02: parse AllCourses.
   * @param filePath absolute path of the selected file
   * @returns one Course per non-empty line after the heading
   * @throws ParseError when the file is empty or unreadable
   */
  parseCourses(filePath: string): Course[] {
    return this.parseIdList(filePath, 'courses', 'course code').map((id) => new Course(id))
  }

  /**
   * FR-03: parse AllClassroomsAndTheirCapacities (semicolon separated).
   * @param filePath absolute path of the selected file
   * @returns one Classroom per "id;capacity" line
   * @throws ParseError with the line number when a capacity is not a positive integer
   */
  parseClassrooms(filePath: string): Classroom[] {
    const fileName = basename(filePath)
    this.warnings = []

    const lines = this.readNonEmptyLines(filePath, 'classrooms')
    // Only a real heading is skipped: like the students/courses heading, its first field
    // contains spaces ("ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM"). A first
    // line shaped like a data row is validated below, so an invalid row is reported with its
    // line number instead of being dropped.
    if (lines.length > 0) {
      const [first, second] = lines[0].text.split(';').map((x) => x.trim())
      if (
        /\s/.test(first) &&
        (!second || /capacity|capacities|kapasite/i.test(second)) &&
        !/\d/.test(first)
      )
        lines.shift()
    }
    if (lines.length === 0) {
      throw new ParseError(
        'classrooms',
        fileName,
        null,
        'The file contains no classrooms.',
        'NO_RECORDS',
        { category: 'classrooms' },
      )
    }

    const classrooms: Classroom[] = []
    const firstSeenAt = new Map<string, number>()
    for (const { lineNumber, text } of lines) {
      const parts = text.split(';').map((part) => part.trim())
      if (parts.length !== 2 || parts[0] === '' || !ROOM_ID.test(parts[0])) {
        throw new ParseError(
          'classrooms',
          fileName,
          lineNumber,
          `Expected "classroomId;capacity", found "${text}".`,
          'INVALID_CLASSROOM_ROW',
          { value: text },
        )
      }
      const [classroomId, capacityText] = parts
      const capacity = Number(capacityText)
      // Digits only (no sign, decimal point or exponent), and small enough to be exact.
      if (!/^\d+$/.test(capacityText) || !Number.isSafeInteger(capacity) || capacity <= 0) {
        throw new ParseError(
          'classrooms',
          fileName,
          lineNumber,
          `Capacity of ${classroomId} must be a positive integer, found "${capacityText}".`,
          'INVALID_CAPACITY',
          { classroomId, value: capacityText },
        )
      }
      if (this.isFirstOccurrence(firstSeenAt, classroomId, lineNumber, fileName, 'classroom')) {
        classrooms.push(new Classroom(classroomId, capacity))
      }
    }
    return classrooms
  }

  /**
   * FR-04: parse AllAttendanceLists.
   * @param filePath absolute path of the selected file
   * @returns map from course code to registered student IDs
   * @throws ParseError for blocks that cannot be read (reported, then skipped)
   */
  parseAttendance(filePath: string): AttendanceMap {
    const fileName = basename(filePath)
    this.warnings = []
    const warn = (
      lineNumber: number,
      message: string,
      code: ImportIssueCode,
      params?: Record<string, string | number>,
    ): void => {
      this.warnings.push({
        severity: 'warning',
        fileName,
        lineNumber,
        message,
        code,
        ...(params ? { params } : {}),
      })
    }

    const lines = this.readNonEmptyLines(filePath, 'attendance')
    // optional heading line (has spaces and is not a list)
    if (
      lines.length > 0 &&
      !lines[0].text.startsWith('[') &&
      !COURSE_CODE.test(lines[0].text) &&
      /\s/.test(lines[0].text)
    ) {
      lines.shift()
    }

    const attendance: AttendanceMap = new Map()
    const firstSeenAt = new Map<string, number>()
    let i = 0
    while (i < lines.length) {
      const { lineNumber, text } = lines[i]
      i++
      if (text.startsWith('[')) {
        warn(
          lineNumber,
          'Student list without a course code line; ignored.',
          'ATTENDANCE_MISSING_COURSE',
        )
        continue
      }
      if (!isCourse(text)) {
        warn(
          lineNumber,
          `Expected a course code, found "${text}"; ignored.`,
          'ATTENDANCE_INVALID_COURSE',
          { value: text },
        )
        continue
      }
      if (i >= lines.length || !lines[i].text.startsWith('[')) {
        warn(
          lineNumber,
          `Course ${text} has no student list; ignored.`,
          'ATTENDANCE_NO_STUDENT_LIST',
          {
            courseId: text,
          },
        )
        continue
      }

      // the list can continue on the next lines until the closing ]
      const listLine = lines[i].lineNumber
      let listText = lines[i].text
      i++
      while (!listText.endsWith(']') && i < lines.length && !isCourse(lines[i].text)) {
        listText += ' ' + lines[i].text
        i++
      }
      if (!listText.endsWith(']')) {
        warn(
          listLine,
          `Student list of ${text} is not closed with "]".`,
          'ATTENDANCE_UNCLOSED_LIST',
          {
            courseId: text,
          },
        )
      }

      const studentIds: string[] = []
      const inList = new Set<string>()
      const inner = listText.replace(/^\[/, '').replace(/\]$/, '')
      for (const entry of splitListEntries(inner)) {
        const id = entry.replace(/^['"]|['"]$/g, '').trim()
        if (id === '') continue
        if (!ID_PATTERN.test(id)) {
          warn(
            listLine,
            `Unreadable entry "${entry}" in the list of ${text}; ignored.`,
            'ATTENDANCE_UNREADABLE_ENTRY',
            { value: entry, courseId: text },
          )
          continue
        }
        if (inList.has(id)) {
          warn(
            listLine,
            `Student ${id} appears twice in the list of ${text}; ignored.`,
            'ATTENDANCE_DUPLICATE_STUDENT',
            { studentId: id, courseId: text },
          )
          continue
        }
        inList.add(id)
        studentIds.push(id)
      }

      const previous = firstSeenAt.get(text)
      if (previous !== undefined) {
        warn(
          lineNumber,
          `Duplicate course "${text}" (first seen on line ${previous}); ignored.`,
          'ATTENDANCE_DUPLICATE_COURSE',
          { courseId: text, previousLine: previous },
        )
        continue
      }
      firstSeenAt.set(text, lineNumber)
      attendance.set(text, studentIds)
    }

    if (attendance.size === 0) {
      throw new ParseError(
        'attendance',
        fileName,
        null,
        'The file contains no course lists.',
        'NO_RECORDS',
        { category: 'attendance' },
      )
    }
    return attendance
  }

  /**
   * Reads a text file and returns its lines without line terminators.
   * Shared by all parse methods; handles BOM and CRLF line endings.
   */
  protected readLines(filePath: string): string[] {
    return splitLines(readFileSync(filePath, 'utf8'))
  }

  // used by parseStudents and parseCourses
  private parseIdList(filePath: string, category: InputCategory, label: string): string[] {
    const fileName = basename(filePath)
    this.warnings = []

    const lines = this.readNonEmptyLines(filePath, category)
    // skip heading (e.g. "STUDENTS"), files without heading also work
    if (
      lines.length > 0 &&
      !(category === 'courses' && COURSE_CODE.test(lines[0].text)) &&
      isHeading(lines[0].text, lines.slice(1, 6))
    ) {
      const heading = lines[0]
      lines.shift()
      // a heading without spaces is only a guess, so report the skipped line (issue #16)
      if (!/\s/.test(heading.text)) {
        this.warnings.push({
          severity: 'warning',
          fileName,
          lineNumber: heading.lineNumber,
          message: `"${heading.text}" was read as a heading and skipped. If it is a ${label}, add a heading line above it.`,
          code: 'HEADING_GUESSED',
          params: { value: heading.text, category },
        })
      }
    }
    if (lines.length === 0) {
      throw new ParseError(
        category,
        fileName,
        null,
        `The file contains no ${label}s.`,
        'NO_RECORDS',
        { category },
      )
    }

    const ids: string[] = []
    const firstSeenAt = new Map<string, number>()
    for (const { lineNumber, text } of lines) {
      if (/[\s;,]/.test(text) && !(category === 'courses' && COURSE_CODE.test(text))) {
        throw new ParseError(
          category,
          fileName,
          lineNumber,
          `Expected a single ${label}, found "${text}".`,
          'INVALID_ID_ROW',
          { category, value: text },
        )
      }
      if (this.isFirstOccurrence(firstSeenAt, text, lineNumber, fileName, label)) ids.push(text)
    }
    return ids
  }

  /**
   * Remembers the line where each ID first appears. For a repeated ID it records a warning
   * and returns false, so the caller keeps only the first occurrence.
   */
  private isFirstOccurrence(
    firstSeenAt: Map<string, number>,
    id: string,
    lineNumber: number,
    fileName: string,
    label: string,
  ): boolean {
    const previous = firstSeenAt.get(id)
    if (previous !== undefined) {
      this.warnings.push({
        severity: 'warning',
        fileName,
        lineNumber,
        message: `Duplicate ${label} "${id}" (first seen on line ${previous}); ignored.`,
        code: 'DUPLICATE_ENTRY',
        params: { value: id, previousLine: previous, label },
      })
      return false
    }
    firstSeenAt.set(id, lineNumber)
    return true
  }

  private readNonEmptyLines(filePath: string, category: InputCategory): NumberedLine[] {
    let raw: string[]
    try {
      raw = this.readLines(filePath)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      throw new ParseError(
        category,
        basename(filePath),
        null,
        `The file cannot be read (${reason}).`,
        'FILE_READ_FAILED',
        { reason },
      )
    }
    return raw
      .map((line, index) => ({ lineNumber: index + 1, text: line.trim() }))
      .filter((line) => line.text.length > 0)
  }
}
