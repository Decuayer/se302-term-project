/**
 * @file fakeConstraints.ts
 * @module tests/helpers
 *
 * Responsibility: Simple stand-ins for the hard-constraint layer (D3-2..D3-6), so the engine
 * (D4-2) can be tested before those tasks are merged. They follow the same rules as the SRS
 * (SR-01..SR-05) but are written for clarity, not speed, and support one room per exam only.
 * Replace them with the real functions once D3-* is merged.
 */
import { readFileSync } from 'node:fs'
import { DEFAULT_SCHEDULER_CONFIG, type SchedulerConfig } from '../../src/core/config/defaults'
import type { ConflictReport } from '../../src/core/constraints/ConflictReport'
import type {
  CandidateAssignment,
  CandidateContext,
} from '../../src/core/constraints/candidateSlots'
import {
  ScheduleConstraintValidator,
  type ConstraintViolation,
} from '../../src/core/constraints/ScheduleConstraintValidator'
import { Classroom } from '../../src/core/models/Classroom'
import { Course } from '../../src/core/models/Course'
import type { Schedule } from '../../src/core/models/Schedule'
import { Student } from '../../src/core/models/Student'
import { TimeSlot } from '../../src/core/models/TimeSlot'
import { SAMPLE_FILES } from './sampleData'

/** Stand-in for generateCandidateSlots (D3-4): every (day, slot, room) allowed by SR-01..SR-05. */
export function fakeGenerateCandidateSlots(
  course: Course,
  context: CandidateContext,
): CandidateAssignment[] {
  const { schedule, classrooms, config } = context
  const validator = new ScheduleConstraintValidator(config)
  const students = new Set(course.enrolledStudentIds)
  const studentExams = schedule.assignments.filter((exam) =>
    exam.studentIds.some((id) => students.has(id)),
  )
  const candidates: CandidateAssignment[] = []

  for (let day = 0; day < schedule.daysCount; day++) {
    for (let slot = 0; slot < schedule.slotsPerDay; slot++) {
      if (!studentRulesAllow(course, day, slot, studentExams, schedule, config)) continue
      const timeSlot = new TimeSlot(day, slot, '')
      for (const room of classrooms) {
        // Rule 3 uses the real checks (D3-3): SR-03 capacity and SR-05 room overlap.
        if (!validator.checkRoomCapacity(room, students.size)) continue
        if (validator.checkRoomAvailable(room, timeSlot, schedule)) {
          candidates.push({ timeSlot, classrooms: [room] })
        }
      }
    }
  }
  return candidates
}

/**
 * SR-01, SR-02 and SR-04 for every student of `course` placed at (day, slot). SR-01 uses the
 * real check (D3-2); SR-02 and SR-04 are still written inline here.
 */
function studentRulesAllow(
  course: Course,
  day: number,
  slot: number,
  studentExams: Schedule['assignments'],
  schedule: Schedule,
  config: SchedulerConfig,
): boolean {
  const validator = new ScheduleConstraintValidator(config)
  for (const studentId of new Set(course.enrolledStudentIds)) {
    if (!validator.checkMaxExamsPerDay(new Student(studentId), day, schedule)) return false
    const sameDay = studentExams.filter(
      (exam) => exam.timeSlot.dayIndex === day && exam.studentIds.includes(studentId),
    )
    if (
      sameDay.some((exam) => Math.abs(exam.timeSlot.slotIndex - slot) < config.minSlotGapPerStudent)
    )
      return false
  }
  return true
}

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
