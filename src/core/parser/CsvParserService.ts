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
import type { Classroom } from '../models/Classroom'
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
  // warnings from the last parse (duplicates etc.)
  public lastIssues: ImportIssueDto[] = []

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
    // TODO [D2-2 | Mehmet Çağan Karataş]: Skip the heading line (it also contains ';'), split each
    // line on ';', trim both parts and validate the capacity. Acceptance: the sample file yields
    // 10 classrooms with capacity 40; "Classroom_02;40 " is accepted.
    throw new NotImplementedError('D2-2')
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
    this.lastIssues = []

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
      const previous = firstSeenAt.get(text)
      if (previous !== undefined) {
        this.lastIssues.push({
          severity: 'warning',
          fileName,
          lineNumber,
          message: `Duplicate ${label} "${text}" (first seen on line ${previous}); ignored.`,
        })
        continue
      }
      firstSeenAt.set(text, lineNumber)
      ids.push(text)
    }
    return ids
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
