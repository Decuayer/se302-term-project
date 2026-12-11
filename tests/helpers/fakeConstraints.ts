/**
 * @file fakeConstraints.ts
 * @module tests/helpers
 *
 * Responsibility: A stand-in for buildConflictReport (D3-6), so the engine (D4-2) can be tested
 * before that task is merged, and a reader for the sample data. Replace the stand-in with the
 * real function once D3-6 is merged.
 */
import { readFileSync } from 'node:fs'
import type { ConflictReport } from '../../src/core/constraints/ConflictReport'
import type { ConstraintViolation } from '../../src/core/constraints/ScheduleConstraintValidator'
import { Classroom } from '../../src/core/models/Classroom'
import { Course } from '../../src/core/models/Course'
import type { Schedule } from '../../src/core/models/Schedule'
import { Student } from '../../src/core/models/Student'
import { SAMPLE_FILES } from './sampleData'

/** Stand-in for buildConflictReport (D3-6). */
export function fakeBuildConflictReport(
  blockedCourses: Course[],
  _partialSchedule: Schedule,
  violations: ConstraintViolation[],
): ConflictReport {
  return {
    blockedCourseIds: blockedCourses.map((course) => course.courseId),
    affectedStudentIds: [],
    reasons: violations.map((v) => ({ courseId: v.courseId, rule: v.rule, detail: v.message })),
  }
}

/** The sample data set, read without the D2 parsers. */
export function readSampleData(): {
  students: Student[]
  courses: Course[]
  classrooms: Classroom[]
} {
  const lines = (file: string) =>
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)

  const attendance = lines(SAMPLE_FILES.attendance)
  const courses: Course[] = []
  for (let i = 0; i + 1 < attendance.length; i += 2) {
    const studentIds = [...attendance[i + 1].matchAll(/'([^']+)'/g)].map((m) => m[1])
    courses.push(new Course(attendance[i], attendance[i], studentIds))
  }
  const classrooms = lines(SAMPLE_FILES.classrooms)
    .slice(1)
    .map((line) => {
      const [id, capacity] = line.split(';')
      return new Classroom(id.trim(), Number(capacity))
    })
  const students = lines(SAMPLE_FILES.students)
    .slice(1)
    .map(
      (id) =>
        new Student(
          id,
          courses.filter((c) => c.enrolledStudentIds.includes(id)).map((c) => c.courseId),
        ),
    )
  return { students, courses, classrooms }
}
