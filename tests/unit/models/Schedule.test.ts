/**
 * Unit tests for the domain models and Schedule query methods.
 * Owners: Mehmet Çağan Karataş (Student, Course, Classroom - D2-1..D2-3),
 *         Alp Salın (Schedule - D4-2)
 * Replace each it.todo with a real test when the task is implemented.
 */
import { describe, expect, it } from 'vitest'
import { Course } from '../../../src/core/models/Course'
import { Student } from '../../../src/core/models/Student'

describe('Student / Course [D2-3]', () => {
  it('Student.addCourse ignores duplicate course codes', () => {
    const student = new Student('Std_ID_001')
    student.addCourse('CourseCode_01')
    student.addCourse('CourseCode_02')
    student.addCourse('CourseCode_01')
    expect(student.enrolledCourseIds).toEqual(['CourseCode_01', 'CourseCode_02'])
  })

  it('Course.registeredCount equals the number of unique students', () => {
    expect(new Course('CourseCode_01').registeredCount).toBe(0)
    const course = new Course('CourseCode_01', 'CourseCode_01', [
      'Std_ID_001',
      'Std_ID_002',
      'Std_ID_001',
    ])
    expect(course.registeredCount).toBe(2)
  })
})

describe('Schedule queries [D4-2]', () => {
  it.todo("getExamsByStudent returns only that student's exams ordered by day and slot")
  it.todo("getExamsByClassroom returns only that room's exams")
  it.todo('getExamsByCourse returns the course assignment')
  it.todo('getExamsByDayAndSlot returns every exam in that slot')
  it.todo('toDto produces a plain serializable object')
})
