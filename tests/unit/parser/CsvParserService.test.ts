/**
 * Unit tests for CsvParserService and input validation.
 * Owner: Mehmet Çağan Karataş - D2-1, D2-2, D2-3, D2-4
 * Replace each it.todo with a real test when the task is implemented.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { CsvParserService } from '../../../src/core/parser/CsvParserService'
import { ParseError } from '../../../src/core/parser/ParseError'
import type { InputCategory } from '../../../src/shared/ipcTypes'

const DATA_DIR = resolve(__dirname, '../../../data')
const STUDENTS_FILE = join(DATA_DIR, 'sampleData_AllStudents.csv')
const COURSES_FILE = join(DATA_DIR, 'sampleData_AllCourses.csv')
const CLASSROOMS_FILE = join(DATA_DIR, 'sampleData_AllClassroomsAndTheirCapacities.csv')
const ROOMS_HEADING = 'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM'

const tempDir = mkdtempSync(join(tmpdir(), 'parser-test-'))
afterAll(() => rmSync(tempDir, { recursive: true, force: true }))

function tempFile(name: string, content: string): string {
  const path = join(tempDir, name)
  writeFileSync(path, content, 'utf8')
  return path
}

/**
 * Asserts that parse() throws a ParseError with the given category, file name, line number and
 * (optionally) message. Fails when nothing is thrown, unlike a try/catch assertion.
 */
function expectParseError(
  parse: () => unknown,
  expected: {
    category: InputCategory
    fileName: string
    lineNumber: number | null
    reason?: RegExp
  },
): void {
  expect(parse).toThrow(ParseError)
  expect(parse).toThrow(
    expect.objectContaining({
      category: expected.category,
      fileName: expected.fileName,
      lineNumber: expected.lineNumber,
      reason: expected.reason ? expect.stringMatching(expected.reason) : expect.any(String),
    }),
  )
}

describe('CsvParserService.parseStudents [D2-1]', () => {
  it('reads 250 students from the sample file', () => {
    const students = new CsvParserService().parseStudents(STUDENTS_FILE)
    expect(students).toHaveLength(250)
    expect(students[0].studentId).toBe('Std_ID_001')
    expect(students[249].studentId).toBe('Std_ID_250')
  })

  it('reads exactly Std_ID_001..Std_ID_250 from the CRLF sample, without the heading', () => {
    const parser = new CsvParserService()
    const ids = parser.parseStudents(STUDENTS_FILE).map((s) => s.studentId)
    // Exact match also proves that no "\r" is left and the last line (no final newline) is kept.
    expect(ids).toEqual(
      Array.from({ length: 250 }, (_, i) => `Std_ID_${String(i + 1).padStart(3, '0')}`),
    )
    expect(ids.some((id) => id.includes('ALL OF THE STUDENTS'))).toBe(false)
    expect(parser.consumeWarnings()).toEqual([])
  })

  it('skips the heading line and blank lines', () => {
    const file = tempFile(
      'students.csv',
      'ALL OF THE STUDENTS IN THE SYSTEM\n\nStd_ID_001\n  \nStd_ID_002\n',
    )
    const ids = new CsvParserService().parseStudents(file).map((s) => s.studentId)
    expect(ids).toEqual(['Std_ID_001', 'Std_ID_002'])
  })

  it('handles a UTF-8 BOM, CRLF line endings and surrounding whitespace', () => {
    const file = tempFile(
      'students-crlf.csv',
      '\uFEFFALL OF THE STUDENTS\r\n Std_ID_001 \r\nStd_ID_002\r\n',
    )
    const ids = new CsvParserService().parseStudents(file).map((s) => s.studentId)
    expect(ids).toEqual(['Std_ID_001', 'Std_ID_002'])
  })

  it('accepts a file without a heading line', () => {
    const file = tempFile('students-noheading.csv', 'Std_ID_001\nStd_ID_002\n')
    expect(new CsvParserService().parseStudents(file)).toHaveLength(2)
  })

  it('reports duplicate student IDs as warnings', () => {
    const file = tempFile('students-dup.csv', 'HEADING LINE\nStd_ID_001\nStd_ID_002\nStd_ID_001\n')
    const parser = new CsvParserService()
    expect(parser.parseStudents(file)).toHaveLength(2)
    const warnings = parser.consumeWarnings()
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatchObject({ severity: 'warning', lineNumber: 4 })
    expect(parser.consumeWarnings()).toHaveLength(0)
  })

  it('rejects a line that is not a single identifier with its line number', () => {
    const file = tempFile('students-bad.csv', 'HEADING LINE\nStd_ID_001\nClassroom_01;40\n')
    expectParseError(() => new CsvParserService().parseStudents(file), {
      category: 'students',
      fileName: 'students-bad.csv',
      lineNumber: 3,
      reason: /Expected a single student ID/,
    })
  })

  it('rejects an empty file and a missing file', () => {
    const empty = tempFile('students-empty.csv', 'ALL OF THE STUDENTS IN THE SYSTEM\n\n')
    expect(() => new CsvParserService().parseStudents(empty)).toThrow(ParseError)
    expect(() => new CsvParserService().parseStudents(join(tempDir, 'missing.csv'))).toThrow(
      ParseError,
    )
  })

  it('rejects a zero-byte file and a heading-only file without a final newline', () => {
    const zeroBytes = tempFile('students-zero.csv', '')
    const headingOnly = tempFile('students-heading.csv', 'ALL OF THE STUDENTS IN THE SYSTEM')
    expect(() => new CsvParserService().parseStudents(zeroBytes)).toThrow(ParseError)
    expect(() => new CsvParserService().parseStudents(headingOnly)).toThrow(ParseError)
  })
})

describe('CsvParserService.parseCourses [D2-1]', () => {
  it('reads 20 courses from the sample file', () => {
    const courses = new CsvParserService().parseCourses(COURSES_FILE)
    expect(courses).toHaveLength(20)
    expect(courses.map((c) => c.courseId)).toEqual(
      Array.from({ length: 20 }, (_, i) => `CourseCode_${String(i + 1).padStart(2, '0')}`),
    )
    expect(courses[0].courseName).toBe('CourseCode_01')
  })

  it('skips the heading line and blank lines and trims values', () => {
    const file = tempFile(
      'courses.csv',
      'ALL OF THE COURSES IN THE SYSTEM\r\n\r\n CourseCode_01 \r\n   \r\nCourseCode_02',
    )
    const ids = new CsvParserService().parseCourses(file).map((c) => c.courseId)
    expect(ids).toEqual(['CourseCode_01', 'CourseCode_02'])
  })

  it('reports duplicate course codes as warnings and keeps one entry', () => {
    const file = tempFile(
      'courses-dup.csv',
      'ALL OF THE COURSES IN THE SYSTEM\nCourseCode_01\nCourseCode_02\nCourseCode_01\n',
    )
    const parser = new CsvParserService()
    expect(parser.parseCourses(file).map((c) => c.courseId)).toEqual([
      'CourseCode_01',
      'CourseCode_02',
    ])
    const warnings = parser.consumeWarnings()
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatchObject({ severity: 'warning', lineNumber: 4 })
    expect(parser.consumeWarnings()).toHaveLength(0)
  })
})

describe('CsvParserService.parseClassrooms [D2-2]', () => {
  it('reads 10 classrooms with capacity 40 from the sample file', () => {
    const classrooms = new CsvParserService().parseClassrooms(CLASSROOMS_FILE)
    expect(classrooms).toHaveLength(10)
    expect(classrooms[0].classroomId).toBe('Classroom_01')
    expect(classrooms[9].classroomId).toBe('Classroom_10')
    expect(classrooms.every((c) => c.capacity === 40)).toBe(true)
  })

  it('accepts trailing whitespace such as "Classroom_02;40 "', () => {
    const file = tempFile(
      'rooms-space.csv',
      'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES\r\nClassroom_01;40\r\n Classroom_02 ; 40 \r\n\r\n',
    )
    const classrooms = new CsvParserService().parseClassrooms(file)
    expect(classrooms.map((c) => [c.classroomId, c.capacity])).toEqual([
      ['Classroom_01', 40],
      ['Classroom_02', 40],
    ])
  })

  it('accepts a file without a heading line', () => {
    const file = tempFile('rooms-noheading.csv', 'Classroom_01;40\nClassroom_02;25\n')
    expect(new CsvParserService().parseClassrooms(file)).toHaveLength(2)
  })

  it('rejects a non-numeric capacity with the line number', () => {
    const file = tempFile(
      'rooms-bad.csv',
      `${ROOMS_HEADING}\nClassroom_01;40\nClassroom_02;forty\n`,
    )
    expectParseError(() => new CsvParserService().parseClassrooms(file), {
      category: 'classrooms',
      fileName: 'rooms-bad.csv',
      lineNumber: 3,
      reason: /Capacity of Classroom_02 must be a positive integer, found "forty"/,
    })
  })

  it('rejects zero, negative and decimal capacities', () => {
    for (const capacity of ['0', '-5', '40.5']) {
      const file = tempFile(
        `rooms-cap-${capacity}.csv`,
        `${ROOMS_HEADING}\nClassroom_01;${capacity}\n`,
      )
      expect(() => new CsvParserService().parseClassrooms(file)).toThrow(ParseError)
    }
  })

  it('rejects a line without exactly one semicolon', () => {
    for (const line of ['Classroom_01', 'Classroom_01;40;extra', ';40']) {
      const file = tempFile('rooms-format.csv', `${ROOMS_HEADING}\n${line}\n`)
      expect(() => new CsvParserService().parseClassrooms(file)).toThrow(ParseError)
    }
  })

  it('reports duplicate classrooms as warnings', () => {
    const file = tempFile('rooms-dup.csv', `${ROOMS_HEADING}\nClassroom_01;40\nClassroom_01;30\n`)
    const parser = new CsvParserService()
    const classrooms = parser.parseClassrooms(file)
    expect(classrooms).toHaveLength(1)
    expect(classrooms[0].capacity).toBe(40)
    expect(parser.consumeWarnings()[0]).toMatchObject({ severity: 'warning', lineNumber: 3 })
  })

  it('rejects an empty file', () => {
    const file = tempFile('rooms-empty.csv', 'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES\n')
    expect(() => new CsvParserService().parseClassrooms(file)).toThrow(ParseError)
  })
})

describe('CsvParserService.parseAttendance [D2-3]', () => {
  it.todo('maps all 20 sample courses to their student lists')
  it.todo('normalizes brackets, quotes and whitespace')
  it.todo('reports unreadable blocks and continues')
})

describe('validation [D2-4]', () => {
  it.todo('rejects an unsupported file extension with a visible error')
  it.todo('detects a file uploaded to the wrong category')
  it.todo('reports unknown course and student IDs in the attendance file')
})
