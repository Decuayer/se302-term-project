/**
 * @file fakeConstraints.ts
 * @module tests/helpers
 *
 * Responsibility: Simple stand-ins for the parts of the hard-constraint layer that are not merged
 * yet (D3-5, D3-6), so the engine (D4-2) can be tested before those tasks are merged. They follow
 * the same rules as the SRS (SR-01..SR-05) but are written for clarity, not speed. A course split
 * across rooms (D-04) is checked part by part, each against its own room.
 * Replace them with the real functions once D3-5 and D3-6 are merged.
 */
import { readFileSync } from 'node:fs'
import { DEFAULT_SCHEDULER_CONFIG, type SchedulerConfig } from '../../src/core/config/defaults'
import type { ConflictReport } from '../../src/core/constraints/ConflictReport'
import type { ConstraintViolation } from '../../src/core/constraints/ScheduleConstraintValidator'
import { Classroom } from '../../src/core/models/Classroom'
import { Course } from '../../src/core/models/Course'
import type { Schedule } from '../../src/core/models/Schedule'
import { Student } from '../../src/core/models/Student'
import { SAMPLE_FILES } from './sampleData'

/** Stand-in for validateFullSchedule (D3-5): reports every SR-01..SR-05 violation. */
export function fakeValidateFullSchedule(
  schedule: Schedule,
  classrooms: Classroom[],
  config: SchedulerConfig = DEFAULT_SCHEDULER_CONFIG,
): ConstraintViolation[] {
  const violations: ConstraintViolation[] = []
  const exams = schedule.assignments
  const capacity = new Map(classrooms.map((room) => [room.classroomId, room.capacity]))

  exams.forEach((exam, i) => {
    if (exam.studentIds.length > (capacity.get(exam.classroomId) ?? 0)) {
      violations.push(violation('SR-03', exam.courseId, null, exam.classroomId))
    }
    for (const other of exams.slice(i + 1)) {
      const sameDay = other.timeSlot.dayIndex === exam.timeSlot.dayIndex
      const gap = Math.abs(other.timeSlot.slotIndex - exam.timeSlot.slotIndex)
      if (sameDay && gap === 0 && other.classroomId === exam.classroomId) {
        violations.push(violation('SR-05', other.courseId, null, other.classroomId))
      }
      if (!sameDay || other.courseId === exam.courseId) continue
      for (const studentId of other.studentIds) {
        if (!exam.studentIds.includes(studentId)) continue
        if (gap === 0) violations.push(violation('SR-04', other.courseId, studentId, null))
        else if (gap < config.minSlotGapPerStudent)
          violations.push(violation('SR-02', other.courseId, studentId, null))
      }
    }
  })

  const examsPerStudentDay = new Map<string, Set<string>>()
  for (const exam of exams) {
    for (const studentId of exam.studentIds) {
      const key = `${studentId}|${exam.timeSlot.dayIndex}`
      const courses = examsPerStudentDay.get(key) ?? new Set<string>()
      courses.add(exam.courseId)
      examsPerStudentDay.set(key, courses)
    }
  }
  for (const [key, courses] of examsPerStudentDay) {
    if (courses.size > config.maxExamsPerStudentPerDay) {
      violations.push(violation('SR-01', [...courses][0], key.split('|')[0], null))
    }
  }
  return violations
}

function violation(
  rule: ConstraintViolation['rule'],
  courseId: string,
  studentId: string | null,
  classroomId: string | null,
): ConstraintViolation {
  return { rule, courseId, studentId, classroomId, message: `${rule} violated by ${courseId}` }
}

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
