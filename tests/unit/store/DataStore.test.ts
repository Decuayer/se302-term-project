/**
 * Unit tests for DataStore.
 * Owner: Mehmet Çağan Karataş - D2-3, D2-4
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { CsvParserService } from '../../../src/core/parser/CsvParserService'
import { DataStore } from '../../../src/core/store/DataStore'
import type { InputCategory } from '../../../src/shared/ipcTypes'

const DATA_DIR = resolve(__dirname, '../../../data')
const SAMPLES: Record<InputCategory, string> = {
  students: join(DATA_DIR, 'sampleData_AllStudents.csv'),
  courses: join(DATA_DIR, 'sampleData_AllCourses.csv'),
  classrooms: join(DATA_DIR, 'sampleData_AllClassroomsAndTheirCapacities.csv'),
  attendance: join(DATA_DIR, 'sampleData_AllAttendanceLists.csv'),
}
const CATEGORIES = Object.keys(SAMPLES) as InputCategory[]

const tempDir = mkdtempSync(join(tmpdir(), 'store-test-'))
afterAll(() => rmSync(tempDir, { recursive: true, force: true }))

function tempFile(name: string, content: string): string {
  const path = join(tempDir, name)
  writeFileSync(path, content, 'utf8')
  return path
}

// imports the four sample files
function sampleStore(): DataStore {
  const store = new DataStore()
  for (const category of CATEGORIES) store.importFile(category, SAMPLES[category])
  return store
}

describe('DataStore.linkEnrollments [D2-3]', () => {
  it('links every sample course with its 40 students on both sides', () => {
    const store = sampleStore()
    store.linkEnrollments()
    const courses = store.getCourses()
    expect(courses.every((course) => course.registeredCount === 40)).toBe(true)
    expect(courses[0].enrolledStudentIds).toEqual(store.getAttendance().get('CourseCode_01'))

    const students = store.getStudents()
    const links = students.reduce((sum, student) => sum + student.enrolledCourseIds.length, 0)
    expect(links).toBe(20 * 40)
    const student170 = students.find((student) => student.studentId === 'Std_ID_170')
    expect(student170?.enrolledCourseIds).toContain('CourseCode_01')
  })

  it('does not duplicate links when called twice', () => {
    const store = sampleStore()
    store.linkEnrollments()
    store.linkEnrollments()
    expect(store.getCourses()[0].registeredCount).toBe(40)
    const links = store
      .getStudents()
      .reduce((sum, student) => sum + student.enrolledCourseIds.length, 0)
    expect(links).toBe(800)
  })

  it('leaves a course without an attendance list empty', () => {
    const store = sampleStore()
    store.getAttendance().delete('CourseCode_05')
    store.linkEnrollments()
    expect(store.getCourses()[4].enrolledStudentIds).toEqual([])
  })
})

describe('DataStore.toWorkerPayload [D2-3]', () => {
  it('includes all students, courses with their students and classrooms', () => {
    const payload = sampleStore().toWorkerPayload(5, 4)
    expect(payload.daysCount).toBe(5)
    expect(payload.slotsPerDay).toBe(4)
    // students without exams are included too
    expect(payload.studentIds).toHaveLength(250)
    expect(payload.courses).toHaveLength(20)
    expect(payload.courses.every((course) => course.enrolledStudentIds.length === 40)).toBe(true)
    expect(payload.classrooms).toHaveLength(10)
    expect(payload.classrooms[0]).toEqual({ classroomId: 'Classroom_01', capacity: 40 })
  })

  it('returns plain data that can be sent to the worker', () => {
    const store = sampleStore()
    const payload = store.toWorkerPayload(5, 4)
    expect(JSON.parse(JSON.stringify(payload))).toEqual(payload)
    // changing the payload does not change the store
    payload.courses[0].enrolledStudentIds.push('Std_ID_999')
    expect(store.getCourses()[0].registeredCount).toBe(40)
  })
})

describe('DataStore import [D2-4]', () => {
  it('starts with all four categories missing and not ready', () => {
    const store = new DataStore()
    const status = store.getStatus()
    expect(Object.keys(status)).toEqual(CATEGORIES)
    for (const category of CATEGORIES) {
      expect(status[category]).toEqual({
        category,
        status: 'missing',
        filePath: null,
        recordCount: 0,
        issues: [],
      })
    }
    expect(store.isReady()).toBe(false)
  })

  it('accepts the four sample files with their record counts and becomes ready', () => {
    const store = new DataStore()
    const counts: Record<InputCategory, number> = {
      students: 250,
      courses: 20,
      classrooms: 10,
      attendance: 20,
    }
    for (const category of CATEGORIES) {
      const state = store.importFile(category, SAMPLES[category])
      expect(state).toMatchObject({
        category,
        status: 'accepted',
        filePath: SAMPLES[category],
        recordCount: counts[category],
      })
      expect(store.isReady()).toBe(category === 'attendance')
    }
    expect(Object.values(store.getStatus()).every((state) => state.issues.length === 0)).toBe(true)
  })

  it('rejects an invalid file with readable issues instead of throwing', () => {
    const store = new DataStore()
    const bad = tempFile(
      'rooms-bad.csv',
      'ALL OF THE CLASSROOMS; AND CAPACITIES\nClassroom_01;40\nClassroom_02;forty\n',
    )
    const state = store.importFile('classrooms', bad)
    expect(state.status).toBe('rejected')
    expect(state.recordCount).toBe(0)
    expect(state.issues[0]).toMatchObject({
      severity: 'error',
      fileName: 'rooms-bad.csv',
      lineNumber: 3,
    })
    expect(store.getClassrooms()).toEqual([])
  })

  it('rejects an unsupported type, a missing file and the wrong category', () => {
    const store = new DataStore()
    expect(store.importFile('students', tempFile('list.xlsx', 'Std_ID_001\n')).status).toBe(
      'rejected',
    )
    expect(store.importFile('students', join(tempDir, 'missing.csv')).status).toBe('rejected')
    const wrong = store.importFile('students', SAMPLES.classrooms)
    expect(wrong.status).toBe('rejected')
    expect(wrong.issues[0].message).toContain('classrooms')
  })

  it('shows parser warnings on the card of an accepted file', () => {
    const store = new DataStore()
    const file = tempFile('dup.csv', 'ALL OF THE STUDENTS\nStd_ID_001\nStd_ID_001\n')
    const state = store.importFile('students', file)
    expect(state.status).toBe('accepted')
    expect(state.recordCount).toBe(1)
    expect(state.issues).toHaveLength(1)
    expect(state.issues[0]).toMatchObject({ severity: 'warning', lineNumber: 3 })
  })

  it('replaces a file, and a rejected replacement removes the old data', () => {
    const store = sampleStore()
    const smaller = tempFile('students-2.csv', 'ALL OF THE STUDENTS\nStd_ID_001\n')
    expect(store.importFile('students', smaller).recordCount).toBe(1)
    expect(store.getStudents()).toHaveLength(1)

    store.importFile('students', tempFile('students-bad.csv', 'Std_ID_001;40\nStd_ID_002;x\n'))
    expect(store.getStudents()).toEqual([])
    expect(store.isReady()).toBe(false)
  })

  it('removeFile resets the category to missing', () => {
    const store = sampleStore()
    store.removeFile('courses')
    expect(store.getStatus().courses).toEqual({
      category: 'courses',
      status: 'missing',
      filePath: null,
      recordCount: 0,
      issues: [],
    })
    expect(store.getCourses()).toEqual([])
    expect(store.isReady()).toBe(false)
  })

  it('rejects the attendance file when it refers to unknown students', () => {
    const store = sampleStore()
    // a students file without Std_ID_170 (it attends CourseCode_01)
    const ids = Array.from({ length: 250 }, (_, i) => `Std_ID_${String(i + 1).padStart(3, '0')}`)
    const file = tempFile('students-short.csv', ids.filter((id) => id !== 'Std_ID_170').join('\n'))
    expect(store.importFile('students', file).status).toBe('accepted')

    const attendance = store.getStatus().attendance
    expect(attendance.status).toBe('rejected')
    expect(attendance.issues[0].message).toContain('Std_ID_170')
    expect(store.isReady()).toBe(false)

    // putting the full file back fixes it
    store.importFile('students', SAMPLES.students)
    expect(store.getStatus().attendance.status).toBe('accepted')
    expect(store.isReady()).toBe(true)
  })

  it('warns on the classrooms card when a course cannot fit in all rooms together', () => {
    const store = sampleStore()
    const rooms = tempFile(
      'rooms-small.csv',
      'ALL OF THE CLASSROOMS; AND CAPACITIES\nClassroom_01;30\n',
    )
    store.importFile('classrooms', rooms)
    const classrooms = store.getStatus().classrooms
    expect(classrooms.status).toBe('accepted')
    expect(classrooms.issues).toHaveLength(20)
    expect(classrooms.issues.every((issue) => issue.severity === 'warning')).toBe(true)
    expect(store.isReady()).toBe(true)
  })

  it('getStatus returns copies that do not change the store', () => {
    const store = sampleStore()
    store.getStatus().students.issues.push({
      severity: 'error',
      fileName: 'x',
      lineNumber: null,
      message: 'x',
    })
    expect(store.getStatus().students.issues).toEqual([])
  })
})

describe('DataStore error types [D2-4]', () => {
  afterEach(() => vi.restoreAllMocks())

  it('rejects a heading-only file for each category with a clear reason', () => {
    const headings: Record<InputCategory, string> = {
      students: 'ALL OF THE STUDENTS IN THE SYSTEM\n',
      courses: 'ALL OF THE COURSES IN THE SYSTEM\n',
      classrooms: 'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM\n',
      attendance: 'ALL ATTENDANCE LISTS\n',
    }
    for (const category of CATEGORIES) {
      const state = new DataStore().importFile(
        category,
        tempFile(`heading-${category}.csv`, headings[category]),
      )
      expect(state.status).toBe('rejected')
      expect(state.issues).toHaveLength(1)
      expect(state.issues[0]).toMatchObject({ severity: 'error' })
      expect(state.issues[0].message).toMatch(/contains no/)
    }
  })

  it('accepts a UTF-8 file with a BOM and rejects a UTF-16 file', () => {
    const store = new DataStore()
    const bom = tempFile('bom.csv', '\uFEFFALL OF THE STUDENTS\nStd_ID_001\nStd_ID_002\n')
    expect(store.importFile('students', bom)).toMatchObject({ status: 'accepted', recordCount: 2 })

    const utf16 = join(tempDir, 'utf16.csv')
    writeFileSync(utf16, Buffer.from('\uFEFFStd_ID_001\n', 'utf16le'))
    const state = store.importFile('students', utf16)
    expect(state.status).toBe('rejected')
    expect(state.issues[0].message).toContain('UTF-8')
    expect(store.getStudents()).toEqual([])
  })

  it('rejects the attendance file when it lists an unknown course code', () => {
    const store = sampleStore()
    const file = tempFile(
      'att-unknown-course.csv',
      "CourseCode_01\n['Std_ID_001']\nCourseCode_99\n['Std_ID_002']\n",
    )
    const state = store.importFile('attendance', file)
    expect(state.status).toBe('rejected')
    expect(state.issues[0]).toMatchObject({ severity: 'error', fileName: 'att-unknown-course.csv' })
    expect(state.issues[0].message).toContain('CourseCode_99')
    expect(store.isReady()).toBe(false)
  })

  it('reports an unexpected failure as a rejected file instead of throwing (NFR-03)', () => {
    const store = sampleStore()
    vi.spyOn(CsvParserService.prototype, 'parseCourses').mockImplementation(() => {
      throw new Error('disk error')
    })
    let state: ReturnType<DataStore['importFile']> | undefined
    expect(() => (state = store.importFile('courses', SAMPLES.courses))).not.toThrow()
    expect(state).toMatchObject({ status: 'rejected', recordCount: 0 })
    expect(state?.issues[0]).toMatchObject({
      severity: 'error',
      fileName: 'sampleData_AllCourses.csv',
      lineNumber: null,
    })
    expect(store.getCourses()).toEqual([])
    expect(store.isReady()).toBe(false)
  })
})
