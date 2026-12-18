/**
 * @file validation.ts
 * @module core/parser
 *
 * Responsibility: Input sanitization and validation rules applied before and after
 * parsing, producing readable issues instead of crashes (NFR-03).
 *
 * Owner: Mehmet Çağan Karataş (Data Parsing & I/O) - D2-4
 * References: SRS FR-06, NFR-03, Sec. 5, Sec. 7
 */
import { readFileSync, statSync } from 'node:fs'
import { basename, extname } from 'node:path'
import type { ImportIssueCode, ImportIssueDto, InputCategory } from '../../shared/ipcTypes'
import type { Classroom } from '../models/Classroom'
import type { Course } from '../models/Course'
import type { Student } from '../models/Student'
import type { AttendanceMap } from './CsvParserService'

/** File extensions accepted by the import screen. */
export const ACCEPTED_EXTENSIONS = ['.csv', '.txt'] as const

const LABELS: Record<InputCategory, string> = {
  students: 'students',
  courses: 'courses',
  classrooms: 'classrooms',
  attendance: 'attendance lists',
}

function fileError(
  fileName: string,
  message: string,
  code?: ImportIssueCode,
  params?: Record<string, string | number>,
): ImportIssueDto {
  return {
    severity: 'error',
    fileName,
    lineNumber: null,
    message,
    ...(code ? { code } : {}),
    ...(params ? { params } : {}),
  }
}

// "A, B, C and 4 more"
function listSome(ids: string[], max = 5): string {
  const shown = ids.slice(0, max).join(', ')
  return ids.length > max ? `${shown} and ${ids.length - max} more` : shown
}

/**
 * Checks that a file exists, is not empty, has an accepted extension and is readable as UTF-8.
 * @returns a list of issues; empty when the file can be parsed
 */
export function validateFileBasics(filePath: string, category: InputCategory): ImportIssueDto[] {
  const fileName = basename(filePath)
  const extension = extname(filePath).toLowerCase()
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(extension)) {
    return [
      fileError(
        fileName,
        `Unsupported file type "${extension || 'none'}". Choose the ${LABELS[category]} file as .csv or .txt.`,
        'UNSUPPORTED_FILE_TYPE',
        { extension: extension || 'none', category },
      ),
    ]
  }

  let size: number
  try {
    const stats = statSync(filePath)
    if (!stats.isFile()) return [fileError(fileName, 'This is not a file.', 'NOT_A_FILE')]
    size = stats.size
  } catch {
    return [fileError(fileName, 'The file cannot be found or opened.', 'FILE_NOT_FOUND')]
  }
  if (size === 0) return [fileError(fileName, 'The file is empty.', 'FILE_EMPTY')]

  try {
    new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(filePath))
  } catch {
    return [
      fileError(
        fileName,
        'The file is not UTF-8 text. Save it as UTF-8 and try again.',
        'NOT_UTF8',
      ),
    ]
  }
  return []
}

function guessCategory(lines: string[]): InputCategory | null {
  const nonEmpty = lines.map((line) => line.trim()).filter((line) => line !== '')
  if (nonEmpty.length === 0) return null
  const sample = nonEmpty.slice(0, 10)

  if (sample.some((line) => line.startsWith('['))) return 'attendance'
  if (sample.slice(1).some((line) => /^[^\s;,]+\s*;\s*\d+$/.test(line))) return 'classrooms'

  const heading = nonEmpty[0].toUpperCase()
  if (/\s/.test(heading)) {
    if (/ATTENDANCE/.test(heading)) return 'attendance'
    if (/CLASSROOM|CAPACIT/.test(heading)) return 'classrooms'
    if (/COURSE/.test(heading)) return 'courses'
    if (/STUDENT/.test(heading)) return 'students'
  }

  const data = sample.slice(/\s/.test(nonEmpty[0]) ? 1 : 0)
  if (data.length > 0 && data.every((line) => /^std_?id/i.test(line))) return 'students'
  if (data.length > 0 && data.every((line) => /^course/i.test(line))) return 'courses'
  return null
}

/**
 * Detects a file dropped into the wrong category (e.g. classrooms file as students).
 * @param lines the file's lines as returned by CsvParserService.readLines
 */
export function detectCategoryMismatch(
  lines: string[],
  expected: InputCategory,
  fileName = '',
): ImportIssueDto | null {
  const guess = guessCategory(lines)
  if (guess === null || guess === expected) return null
  return fileError(
    fileName,
    `This looks like the ${LABELS[guess]} file, not the ${LABELS[expected]} file. Choose the correct file for this card.`,
    'CATEGORY_MISMATCH',
    { actual: guess, expected },
  )
}

/**
 * Cross-file consistency: every course and student in the attendance file must exist
 * in the courses and students files.
 */
export function validateCrossReferences(
  students: Student[],
  courses: Course[],
  attendance: AttendanceMap,
  fileName = '',
): ImportIssueDto[] {
  const issues: ImportIssueDto[] = []
  const knownStudents = new Set(students.map((student) => student.studentId))
  const knownCourses = new Set(courses.map((course) => course.courseId))

  const unknownCourses = [...attendance.keys()].filter((id) => !knownCourses.has(id))
  if (unknownCourses.length > 0) {
    issues.push(
      fileError(
        fileName,
        `${unknownCourses.length} course code(s) in the attendance lists are not in the courses file: ${listSome(unknownCourses)}.`,
        'UNKNOWN_COURSES_IN_ATTENDANCE',
        { count: unknownCourses.length, sample: listSome(unknownCourses) },
      ),
    )
  }

  const unknownStudents = new Set<string>()
  for (const studentIds of attendance.values()) {
    for (const id of studentIds) if (!knownStudents.has(id)) unknownStudents.add(id)
  }
  if (unknownStudents.size > 0) {
    const list = [...unknownStudents]
    issues.push(
      fileError(
        fileName,
        `${unknownStudents.size} student ID(s) in the attendance lists are not in the students file: ${listSome(list)}.`,
        'UNKNOWN_STUDENTS_IN_ATTENDANCE',
        { count: unknownStudents.size, sample: listSome(list) },
      ),
    )
  }

  const empty = courses
    .map((course) => course.courseId)
    .filter((id) => (attendance.get(id) ?? []).length === 0)
  if (empty.length > 0) {
    issues.push({
      severity: 'warning',
      fileName,
      lineNumber: null,
      message: `${empty.length} course(s) have no registered students and need no exam: ${listSome(empty)}.`,
      code: 'EMPTY_COURSES_WARNING',
      params: { count: empty.length, sample: listSome(empty) },
    })
  }
  return issues
}

/**
 * Feasibility pre-check before scheduling: the largest course must fit in the available rooms.
 */
export function validateCapacityFeasibility(
  courses: Course[],
  classrooms: Classroom[],
  fileName = '',
): ImportIssueDto[] {
  // D-04: courses can be split across rooms, so use total capacity
  const total = classrooms.reduce((sum, room) => sum + room.capacity, 0)
  return courses
    .filter((course) => course.registeredCount > total)
    .map((course) => ({
      severity: 'warning' as const,
      fileName,
      lineNumber: null,
      message: `${course.courseId} has ${course.registeredCount} students but all classrooms together seat only ${total}.`,
      code: 'CAPACITY_EXCEEDED_WARNING' as const,
      params: { courseId: course.courseId, count: course.registeredCount, total },
    }))
}
