/**
 * Unit tests for DataStore.
 * Owner: Mehmet Çağan Karataş - D2-3, D2-4
 */
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CsvParserService } from '../../../src/core/parser/CsvParserService'
import { DataStore } from '../../../src/core/store/DataStore'

const DATA_DIR = resolve(__dirname, '../../../data')

// fills the store with the sample files (importFile is D2-4)
function sampleStore(): DataStore {
  const parser = new CsvParserService()
  const store = new DataStore()
  Object.assign(store, {
    students: parser.parseStudents(join(DATA_DIR, 'sampleData_AllStudents.csv')),
    courses: parser.parseCourses(join(DATA_DIR, 'sampleData_AllCourses.csv')),
    classrooms: parser.parseClassrooms(
      join(DATA_DIR, 'sampleData_AllClassroomsAndTheirCapacities.csv'),
    ),
    attendance: parser.parseAttendance(join(DATA_DIR, 'sampleData_AllAttendanceLists.csv')),
  })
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
