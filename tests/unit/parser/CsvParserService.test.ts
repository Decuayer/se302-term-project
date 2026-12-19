/**
 * Unit tests for CsvParserService and input validation.
 * Owner: Mehmet Çağan Karataş - D2-1, D2-2, D2-3, D2-4
 * Replace each it.todo with a real test when the task is implemented.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { Classroom } from '../../../src/core/models/Classroom'
import { Course } from '../../../src/core/models/Course'
import { Student } from '../../../src/core/models/Student'
import { CsvParserService, splitLines } from '../../../src/core/parser/CsvParserService'
import { ParseError } from '../../../src/core/parser/ParseError'
import {
  detectCategoryMismatch,
  validateCapacityFeasibility,
  validateCrossReferences,
  validateFileBasics,
} from '../../../src/core/parser/validation'
import type { InputCategory } from '../../../src/shared/ipcTypes'

const DATA_DIR = resolve(__dirname, '../../../data')
const STUDENTS_FILE = join(DATA_DIR, 'sampleData_AllStudents.csv')
const COURSES_FILE = join(DATA_DIR, 'sampleData_AllCourses.csv')
const CLASSROOMS_FILE = join(DATA_DIR, 'sampleData_AllClassroomsAndTheirCapacities.csv')
const ATTENDANCE_FILE = join(DATA_DIR, 'sampleData_AllAttendanceLists.csv')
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

describe('CsvParserService.parseClassrooms edge cases [D2-2]', () => {
  const rooms = (classrooms: { classroomId: string; capacity: number }[]) =>
    classrooms.map((room) => [room.classroomId, room.capacity])

  it('reads exactly Classroom_01..Classroom_10 with capacity 40 from the CRLF sample', () => {
    const parser = new CsvParserService()
    const classrooms = parser.parseClassrooms(CLASSROOMS_FILE)
    // Exact match proves the heading is skipped, "Classroom_02;40 " is trimmed and no "\r" is left.
    expect(rooms(classrooms)).toEqual(
      Array.from({ length: 10 }, (_, i) => [`Classroom_${String(i + 1).padStart(2, '0')}`, 40]),
    )
    expect(parser.consumeWarnings()).toEqual([])
  })

  it('handles a BOM, LF-only line endings and no final newline', () => {
    const file = tempFile(
      'rooms-bom-lf.csv',
      `\uFEFF${ROOMS_HEADING}\nClassroom_01;40\nClassroom_02;35`,
    )
    expect(rooms(new CsvParserService().parseClassrooms(file))).toEqual([
      ['Classroom_01', 40],
      ['Classroom_02', 35],
    ])
  })

  it('ignores blank lines anywhere, including before the heading', () => {
    const file = tempFile(
      'rooms-blank.csv',
      `\r\n  \r\n${ROOMS_HEADING}\r\n\r\nClassroom_01;40\r\n\t\r\n\r\nClassroom_02;30\r\n\r\n`,
    )
    expect(rooms(new CsvParserService().parseClassrooms(file))).toEqual([
      ['Classroom_01', 40],
      ['Classroom_02', 30],
    ])
  })

  it('trims whitespace around the ID, the semicolon and the capacity', () => {
    const file = tempFile('rooms-ws.csv', `${ROOMS_HEADING}\n \tClassroom_01 \t; \t40 \t\n`)
    expect(rooms(new CsvParserService().parseClassrooms(file))).toEqual([['Classroom_01', 40]])
  })

  it.each([
    ['a zero-byte file', 'rooms-zero.csv', ''],
    ['a heading-only file', 'rooms-heading-only.csv', ROOMS_HEADING],
  ])('rejects %s as containing no classrooms', (_label, name, content) => {
    const file = tempFile(name, content)
    expectParseError(() => new CsvParserService().parseClassrooms(file), {
      category: 'classrooms',
      fileName: name,
      lineNumber: null,
      reason: /no classrooms/,
    })
  })

  it('reports a missing file as a ParseError', () => {
    expectParseError(() => new CsvParserService().parseClassrooms(join(tempDir, 'nope.csv')), {
      category: 'classrooms',
      fileName: 'nope.csv',
      lineNumber: null,
      reason: /cannot be read/,
    })
  })

  it.each([
    ['Classroom_01;abc', /positive integer/],
    ['Classroom_01;0', /positive integer/],
    ['Classroom_01;-5', /positive integer/],
    ['Classroom_01;40.5', /positive integer/],
    [';40', /Expected "classroomId;capacity"/],
    ['Classroom_01', /Expected "classroomId;capacity"/],
  ])('reports an invalid first row "%s" in a file without a heading on line 1', (row, reason) => {
    const file = tempFile('rooms-first-row.csv', `${row}\nClassroom_02;40\n`)
    expectParseError(() => new CsvParserService().parseClassrooms(file), {
      category: 'classrooms',
      fileName: 'rooms-first-row.csv',
      lineNumber: 1,
      reason,
    })
  })

  it.each([
    'forty',
    '0',
    '-5',
    '40.5',
    '+40',
    '4e1',
    '0x28',
    '9007199254740993',
    '99999999999999999999',
  ])('rejects the capacity "%s" with its line number', (capacity) => {
    const file = tempFile(
      'rooms-capacity.csv',
      `${ROOMS_HEADING}\nClassroom_01;40\nClassroom_02;${capacity}\n`,
    )
    expectParseError(() => new CsvParserService().parseClassrooms(file), {
      category: 'classrooms',
      fileName: 'rooms-capacity.csv',
      lineNumber: 3,
      reason: /Capacity of Classroom_02 must be a positive integer/,
    })
  })

  it.each([
    [
      'a missing capacity',
      'Classroom_01;',
      /Capacity of Classroom_01 must be a positive integer, found ""/,
    ],
    ['a missing ID', ';40', /Expected "classroomId;capacity"/],
    ['an extra field', 'Classroom_01;40;extra', /Expected "classroomId;capacity"/],
    ['a trailing semicolon', 'Classroom_01;40;', /Expected "classroomId;capacity"/],
    ['no semicolon', 'Classroom_01 40', /Expected "classroomId;capacity"/],
  ])('rejects a row with %s', (_label, row, reason) => {
    const file = tempFile('rooms-shape.csv', `${ROOMS_HEADING}\n${row}\n`)
    expectParseError(() => new CsvParserService().parseClassrooms(file), {
      category: 'classrooms',
      fileName: 'rooms-shape.csv',
      lineNumber: 2,
      reason,
    })
  })

  it('reports each duplicate classroom once and keeps the first occurrence', () => {
    const file = tempFile(
      'rooms-dups.csv',
      `${ROOMS_HEADING}\nClassroom_01;40\nClassroom_02;30\nClassroom_01;20\nClassroom_01;10\n`,
    )
    const parser = new CsvParserService()

    expect(rooms(parser.parseClassrooms(file))).toEqual([
      ['Classroom_01', 40],
      ['Classroom_02', 30],
    ])
    expect(parser.consumeWarnings()).toEqual([
      {
        severity: 'warning',
        fileName: 'rooms-dups.csv',
        lineNumber: 4,
        message: 'Duplicate classroom "Classroom_01" (first seen on line 2); ignored.',
        code: 'DUPLICATE_ENTRY',
        params: { label: 'classroom', value: 'Classroom_01', previousLine: 2 },
      },
      {
        severity: 'warning',
        fileName: 'rooms-dups.csv',
        lineNumber: 5,
        message: 'Duplicate classroom "Classroom_01" (first seen on line 2); ignored.',
        code: 'DUPLICATE_ENTRY',
        params: { label: 'classroom', value: 'Classroom_01', previousLine: 2 },
      },
    ])
  })
})

describe('CsvParserService.consumeWarnings', () => {
  const duplicateFiles = () => ({
    students: tempFile(
      'w-students.csv',
      'ALL OF THE STUDENTS IN THE SYSTEM\nStd_ID_001\nStd_ID_001\n',
    ),
    courses: tempFile(
      'w-courses.csv',
      'ALL OF THE COURSES IN THE SYSTEM\nCourseCode_01\nCourseCode_01\n',
    ),
    classrooms: tempFile('w-rooms.csv', `${ROOMS_HEADING}\nClassroom_01;40\nClassroom_01;40\n`),
  })

  it('behaves the same for students, courses and classrooms: one warning, then cleared', () => {
    const files = duplicateFiles()
    const parser = new CsvParserService()
    const parses = [
      () => parser.parseStudents(files.students),
      () => parser.parseCourses(files.courses),
      () => parser.parseClassrooms(files.classrooms),
    ]
    for (const parse of parses) {
      parse()
      expect(parser.consumeWarnings()).toHaveLength(1)
      expect(parser.consumeWarnings()).toEqual([])
    }
  })

  it('resets the warnings at the start of every parse', () => {
    const files = duplicateFiles()
    const parser = new CsvParserService()
    parser.parseClassrooms(files.classrooms)
    // Not consumed: the next parse must not carry the old warning over.
    parser.parseStudents(STUDENTS_FILE)
    expect(parser.consumeWarnings()).toEqual([])

    parser.parseCourses(files.courses)
    parser.parseClassrooms(CLASSROOMS_FILE)
    expect(parser.consumeWarnings()).toEqual([])
  })

  it('starts empty and also resets when a parse fails', () => {
    const files = duplicateFiles()
    const parser = new CsvParserService()
    expect(parser.consumeWarnings()).toEqual([])

    parser.parseStudents(files.students)
    expect(() => parser.parseClassrooms(join(tempDir, 'missing.csv'))).toThrow(ParseError)
    expect(parser.consumeWarnings()).toEqual([])
  })
})

describe('CsvParserService.parseAttendance [D2-3]', () => {
  it('maps all 20 sample courses to their student lists', () => {
    const parser = new CsvParserService()
    const attendance = parser.parseAttendance(ATTENDANCE_FILE)
    expect(attendance.size).toBe(20)
    expect([...attendance.keys()]).toEqual(
      Array.from({ length: 20 }, (_, i) => `CourseCode_${String(i + 1).padStart(2, '0')}`),
    )
    for (const studentIds of attendance.values()) expect(studentIds).toHaveLength(40)
    expect(attendance.get('CourseCode_01')?.slice(0, 2)).toEqual(['Std_ID_170', 'Std_ID_077'])
    expect(parser.consumeWarnings()).toEqual([])
  })

  it('matches every sample list exactly, in file order', () => {
    // independent reading of the raw file: each course line is followed by its bracketed list
    const lines = readFileSync(ATTENDANCE_FILE, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line.trim() !== '')
    const expected = new Map<string, string[]>()
    for (let i = 0; i < lines.length; i += 2) {
      expected.set(lines[i].trim(), lines[i + 1].match(/Std_ID_\d+/g) ?? [])
    }
    const attendance = new CsvParserService().parseAttendance(ATTENDANCE_FILE)

    expect(attendance).toEqual(expected)
    // 239 distinct students attend at least one course; 11 of the 250 attend none
    expect(new Set([...attendance.values()].flat()).size).toBe(239)
  })

  it('normalizes brackets, quotes and whitespace', () => {
    const file = tempFile(
      'att-format.csv',
      '\uFEFFCourseCode_01\r\n[ \'Std_ID_001\' ,"Std_ID_002",  Std_ID_003 ]\r\n\r\n CourseCode_02 \r\n[]\r\n',
    )
    const attendance = new CsvParserService().parseAttendance(file)
    expect(attendance.get('CourseCode_01')).toEqual(['Std_ID_001', 'Std_ID_002', 'Std_ID_003'])
    expect(attendance.get('CourseCode_02')).toEqual([])
  })

  it('reads a list that continues on the next lines', () => {
    const file = tempFile(
      'att-multiline.csv',
      "CourseCode_01\n['Std_ID_001',\n'Std_ID_002',\n'Std_ID_003']\n\nCourseCode_02\n['Std_ID_004']\n",
    )
    const attendance = new CsvParserService().parseAttendance(file)
    expect(attendance.get('CourseCode_01')).toEqual(['Std_ID_001', 'Std_ID_002', 'Std_ID_003'])
    expect(attendance.get('CourseCode_02')).toEqual(['Std_ID_004'])
  })

  it('reports unreadable blocks and continues', () => {
    const file = tempFile(
      'att-broken.csv',
      [
        "['Std_ID_009']", // list without a course line
        'CourseCode_01',
        "['Std_ID_001', 'Std ID 002', 'Std_ID_003']", // unreadable entry
        '',
        'CourseCode_02', // no list
        '',
        'CourseCode_03',
        "['Std_ID_004']",
      ].join('\n'),
    )
    const parser = new CsvParserService()
    const attendance = parser.parseAttendance(file)
    expect([...attendance.keys()]).toEqual(['CourseCode_01', 'CourseCode_03'])
    expect(attendance.get('CourseCode_01')).toEqual(['Std_ID_001', 'Std_ID_003'])
    const warnings = parser.consumeWarnings()
    expect(warnings.map((w) => w.lineNumber)).toEqual([1, 3, 5])
    expect(warnings.every((w) => w.severity === 'warning')).toBe(true)
  })

  it('warns about duplicate courses and duplicate students in a list', () => {
    const file = tempFile(
      'att-dup.csv',
      "CourseCode_01\n['Std_ID_001', 'Std_ID_001']\n\nCourseCode_01\n['Std_ID_002']\n",
    )
    const parser = new CsvParserService()
    const attendance = parser.parseAttendance(file)
    expect(attendance.get('CourseCode_01')).toEqual(['Std_ID_001'])
    expect(parser.consumeWarnings().map((w) => w.lineNumber)).toEqual([2, 4])
  })

  it('warns when a list is not closed', () => {
    const file = tempFile('att-open.csv', "CourseCode_01\n['Std_ID_001', 'Std_ID_002'\n")
    const parser = new CsvParserService()
    expect(parser.parseAttendance(file).get('CourseCode_01')).toEqual(['Std_ID_001', 'Std_ID_002'])
    expect(parser.consumeWarnings()).toHaveLength(1)
  })

  it('skips a heading line', () => {
    const file = tempFile(
      'att-heading.csv',
      "ALL OF THE ATTENDANCE LISTS\nCourseCode_01\n['Std_ID_001']\n",
    )
    expect([...new CsvParserService().parseAttendance(file).keys()]).toEqual(['CourseCode_01'])
  })

  it('rejects a file without any course list', () => {
    const empty = tempFile('att-empty.csv', '\n\n')
    const noLists = tempFile('att-nolists.csv', 'CourseCode_01\nCourseCode_02\n')
    expect(() => new CsvParserService().parseAttendance(empty)).toThrow(ParseError)
    expect(() => new CsvParserService().parseAttendance(noLists)).toThrow(ParseError)
  })
})

describe('validation [D2-4]', () => {
  const SAMPLES: Record<InputCategory, string> = {
    students: STUDENTS_FILE,
    courses: COURSES_FILE,
    classrooms: CLASSROOMS_FILE,
    attendance: ATTENDANCE_FILE,
  }
  const CATEGORIES = Object.keys(SAMPLES) as InputCategory[]
  const linesOf = (file: string) => splitLines(readFileSync(file, 'utf8'))

  it('rejects an unsupported file extension with a visible error', () => {
    const file = tempFile('students.xlsx', 'Std_ID_001\n')
    const issues = validateFileBasics(file, 'students')
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ severity: 'error', fileName: 'students.xlsx' })
    expect(issues[0].message).toContain('.xlsx')
  })

  it('accepts the sample files and .txt files', () => {
    for (const category of CATEGORIES) {
      expect(validateFileBasics(SAMPLES[category], category)).toEqual([])
    }
    expect(validateFileBasics(tempFile('ids.TXT', 'Std_ID_001\n'), 'students')).toEqual([])
  })

  it('rejects a missing file, an empty file and a file that is not UTF-8', () => {
    const missing = validateFileBasics(join(tempDir, 'nope.csv'), 'students')
    const empty = validateFileBasics(tempFile('empty.csv', ''), 'students')
    const latin1 = join(tempDir, 'latin1.csv')
    writeFileSync(latin1, Buffer.from([0x53, 0x74, 0xfc, 0x64, 0x0a]))
    const notUtf8 = validateFileBasics(latin1, 'students')
    for (const issues of [missing, empty, notUtf8]) {
      expect(issues).toHaveLength(1)
      expect(issues[0].severity).toBe('error')
    }
  })

  it('detects a file uploaded to the wrong category', () => {
    for (const actual of CATEGORIES) {
      for (const expected of CATEGORIES) {
        const issue = detectCategoryMismatch(linesOf(SAMPLES[actual]), expected, 'x.csv')
        if (actual === expected) expect(issue).toBeNull()
        else expect(issue).toMatchObject({ severity: 'error', fileName: 'x.csv' })
      }
    }
  })

  it('does not guess when the content is unclear', () => {
    expect(detectCategoryMismatch(['A1', 'B2'], 'students')).toBeNull()
    expect(detectCategoryMismatch([], 'courses')).toBeNull()
  })

  it('reports unknown course and student IDs in the attendance file', () => {
    const students = [new Student('Std_ID_001'), new Student('Std_ID_002')]
    const courses = [new Course('CourseCode_01'), new Course('CourseCode_02')]
    const attendance = new Map([
      ['CourseCode_01', ['Std_ID_001', 'Std_ID_009']],
      ['CourseCode_02', ['Std_ID_002']],
      ['CourseCode_99', ['Std_ID_001']],
    ])
    const issues = validateCrossReferences(students, courses, attendance, 'att.csv')
    expect(issues.filter((issue) => issue.severity === 'error')).toHaveLength(2)
    expect(issues[0].message).toContain('CourseCode_99')
    expect(issues[1].message).toContain('Std_ID_009')
    expect(issues.every((issue) => issue.fileName === 'att.csv')).toBe(true)
  })

  it('warns about courses without students and finds no problem in the samples', () => {
    const students = [new Student('Std_ID_001')]
    const courses = [new Course('CourseCode_01'), new Course('CourseCode_02')]
    const issues = validateCrossReferences(
      students,
      courses,
      new Map([['CourseCode_01', ['Std_ID_001']]]),
    )
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ severity: 'warning' })
    expect(issues[0].message).toContain('CourseCode_02')

    const parser = new CsvParserService()
    const sample = validateCrossReferences(
      parser.parseStudents(STUDENTS_FILE),
      parser.parseCourses(COURSES_FILE),
      parser.parseAttendance(ATTENDANCE_FILE),
    )
    expect(sample).toEqual([])
  })

  it('warns only when a course is larger than all classrooms together (D-04)', () => {
    const big = new Course('CourseCode_01', 'CourseCode_01', ['a', 'b', 'c'])
    const fits = new Course('CourseCode_02', 'CourseCode_02', ['a', 'b'])
    const rooms = [new Classroom('Classroom_01', 1), new Classroom('Classroom_02', 1)]
    // CourseCode_02 is larger than every single room but can be split, so no warning
    const issues = validateCapacityFeasibility([big, fits], rooms, 'rooms.csv')
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ severity: 'warning', fileName: 'rooms.csv' })
    expect(issues[0].message).toContain('CourseCode_01')
  })
})

describe('heading and line endings [issue #16]', () => {
  it('skips a heading without spaces instead of importing it', () => {
    const students = tempFile('students-word.csv', 'STUDENTS\nStd_ID_001\nStd_ID_002\n')
    const courses = tempFile('courses-word.csv', 'COURSES\nCourseCode_01\nCourseCode_02\n')
    const parser = new CsvParserService()
    expect(parser.parseStudents(students).map((s) => s.studentId)).toEqual([
      'Std_ID_001',
      'Std_ID_002',
    ])
    expect(parser.parseCourses(courses).map((c) => c.courseId)).toEqual([
      'CourseCode_01',
      'CourseCode_02',
    ])
  })

  it('reports a skipped heading without spaces, so a real ID is never dropped silently', () => {
    const parser = new CsvParserService()
    const file = tempFile('students-odd-first.csv', 'S1\nStd_ID_002\nStd_ID_003\n')
    expect(parser.parseStudents(file)).toHaveLength(2)
    expect(parser.consumeWarnings()).toEqual([
      {
        severity: 'warning',
        fileName: 'students-odd-first.csv',
        lineNumber: 1,
        message:
          '"S1" was read as a heading and skipped. If it is a student ID, add a heading line above it.',
        code: 'HEADING_GUESSED',
        params: { value: 'S1', category: 'students' },
      },
    ])

    // the sample heading has spaces and needs no warning
    parser.parseStudents(STUDENTS_FILE)
    expect(parser.consumeWarnings()).toEqual([])
  })

  it('keeps the first ID when there is no heading', () => {
    const file = tempFile('students-plain.csv', 'Std_ID_001\nStd_ID_002\nStd_ID_010\n')
    expect(new CsvParserService().parseStudents(file)).toHaveLength(3)
  })

  it('reads files with old Mac (CR-only) line endings', () => {
    const students = tempFile('students-cr.csv', 'ALL OF THE STUDENTS\rStd_ID_001\rStd_ID_002\r')
    const attendance = tempFile(
      'att-cr.csv',
      "CourseCode_01\r['Std_ID_001', 'Std_ID_002']\r\rCourseCode_02\r['Std_ID_002']\r",
    )
    const parser = new CsvParserService()
    expect(parser.parseStudents(students)).toHaveLength(2)
    expect(parser.parseAttendance(attendance).get('CourseCode_01')).toEqual([
      'Std_ID_001',
      'Std_ID_002',
    ])
  })
})

describe('attendance list separators [issue #51]', () => {
  it('splits a list separated by semicolons', () => {
    const file = tempFile(
      'att-semicolon.csv',
      "CourseCode_01\n['Std_ID_001'; 'Std_ID_002';'Std_ID_003']\n",
    )
    expect(new CsvParserService().parseAttendance(file).get('CourseCode_01')).toEqual([
      'Std_ID_001',
      'Std_ID_002',
      'Std_ID_003',
    ])
  })

  it('splits a list separated only by whitespace', () => {
    const file = tempFile(
      'att-spaces.csv',
      "CourseCode_01\n['Std_ID_003' 'Std_ID_004']\nCourseCode_02\n[Std_ID_005   Std_ID_006\tStd_ID_007]\n",
    )
    const parser = new CsvParserService()
    const attendance = parser.parseAttendance(file)
    expect(attendance.get('CourseCode_01')).toEqual(['Std_ID_003', 'Std_ID_004'])
    expect(attendance.get('CourseCode_02')).toEqual(['Std_ID_005', 'Std_ID_006', 'Std_ID_007'])
    expect(parser.consumeWarnings()).toHaveLength(0)
  })

  it('splits a list with mixed separators and a trailing separator', () => {
    const file = tempFile(
      'att-mixed.csv',
      "CourseCode_01\n['Std_ID_001', 'Std_ID_002'; \"Std_ID_003\" Std_ID_004,;]\n",
    )
    expect(new CsvParserService().parseAttendance(file).get('CourseCode_01')).toEqual([
      'Std_ID_001',
      'Std_ID_002',
      'Std_ID_003',
      'Std_ID_004',
    ])
  })

  it('reports an unreadable entry and keeps the readable ones of the same list', () => {
    const file = tempFile(
      'att-bad-entry.csv',
      "CourseCode_01\n['Std_ID_001'; 'Std ID 002' 'Std_ID_003']\n",
    )
    const parser = new CsvParserService()
    expect(parser.parseAttendance(file).get('CourseCode_01')).toEqual(['Std_ID_001', 'Std_ID_003'])
    const warnings = parser.consumeWarnings()
    expect(warnings).toHaveLength(1)
    expect(warnings[0].lineNumber).toBe(2)
    expect(warnings[0].message).toMatch(/Std ID 002/)
  })
})

it('preserves spaced campus identifiers even on the first line without a heading', () => {
  const parser = new CsvParserService()
  expect(
    parser.parseClassrooms(tempFile('campus.csv', 'M 403;25\nK Lab;40')).map((r) => r.classroomId),
  ).toEqual(['M 403', 'K Lab'])
  expect(
    parser.parseCourses(tempFile('courses-spaced.csv', 'SE 302\nCE323')).map((c) => c.courseId),
  ).toEqual(['SE 302', 'CE323'])
  expect(
    parser
      .parseAttendance(tempFile('attendance-spaced.csv', "SE 302\n['S1']\nCE323\n['S2']"))
      .get('SE 302'),
  ).toEqual(['S1'])
})
