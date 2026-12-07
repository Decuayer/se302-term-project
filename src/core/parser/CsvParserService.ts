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
import { NotImplementedError } from '../../shared/errors'
import type { ImportIssueDto, InputCategory } from '../../shared/ipcTypes'
import { Classroom } from '../models/Classroom'
import { Course } from '../models/Course'
import { Student } from '../models/Student'
import { ParseError } from './ParseError'

/** Course code -> registered student IDs, as read from AllAttendanceLists. */
export type AttendanceMap = Map<string, string[]>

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
    if (lines.length > 0 && /\s/.test(lines[0].text.split(';')[0].trim())) lines.shift()
    if (lines.length === 0) {
      throw new ParseError('classrooms', fileName, null, 'The file contains no classrooms.')
    }

    const classrooms: Classroom[] = []
    const firstSeenAt = new Map<string, number>()
    for (const { lineNumber, text } of lines) {
      const parts = text.split(';').map((part) => part.trim())
      if (parts.length !== 2 || parts[0] === '' || /[\s,]/.test(parts[0])) {
        throw new ParseError(
          'classrooms',
          fileName,
          lineNumber,
          `Expected "classroomId;capacity", found "${text}".`,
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
    // TODO [D2-3 | Mehmet Çağan Karataş]: Parse "course line / bracketed list line / blank line"
    // blocks, strip brackets, quotes and whitespace, and collect unreadable entries as issues
    // (SRS Sec. 5 note). Acceptance: all 20 sample courses are mapped to their student lists.
    throw new NotImplementedError('D2-3')
  }

  /**
   * Reads a text file and returns its lines without line terminators.
   * Shared by all parse methods; handles BOM and CRLF line endings.
   */
  protected readLines(filePath: string): string[] {
    const content = readFileSync(filePath, 'utf8')
    return content.replace(/^\uFEFF/, '').split(/\r?\n/)
  }

  // used by parseStudents and parseCourses
  private parseIdList(filePath: string, category: InputCategory, label: string): string[] {
    const fileName = basename(filePath)
    this.warnings = []

    const lines = this.readNonEmptyLines(filePath, category)
    // skip heading line (it has spaces), files without heading also work
    if (lines.length > 0 && /\s/.test(lines[0].text)) lines.shift()
    if (lines.length === 0) {
      throw new ParseError(category, fileName, null, `The file contains no ${label}s.`)
    }

    const ids: string[] = []
    const firstSeenAt = new Map<string, number>()
    for (const { lineNumber, text } of lines) {
      if (/[\s;,]/.test(text)) {
        throw new ParseError(
          category,
          fileName,
          lineNumber,
          `Expected a single ${label}, found "${text}".`,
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
      )
    }
    return raw
      .map((line, index) => ({ lineNumber: index + 1, text: line.trim() }))
      .filter((line) => line.text.length > 0)
  }
}
