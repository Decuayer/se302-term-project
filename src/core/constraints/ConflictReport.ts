/**
 * @file ConflictReport.ts
 * @module core/constraints
 *
 * Responsibility: Explains why no valid schedule could be generated, so the user sees
 * which courses and students block the solution instead of an invalid timetable.
 *
 * Owner: Çağrı Taşöz (Constraint Validation) - D3-6
 * Consumers: Alp Salın (engine failure path, D4-3), Kutluay Aydın (failure toast, D5-5)
 * References: SRS SR-08, FR-09
 */
import type { ConflictReportDto } from '../../shared/ipcTypes'
import type { Course } from '../models/Course'
import { Schedule } from '../models/Schedule'
import { Student } from '../models/Student'
import { TimeSlot } from '../models/TimeSlot'
import {
  ScheduleConstraintValidator,
  type ConstraintViolation,
  type HardRule,
} from './ScheduleConstraintValidator'

export interface ConflictReason {
  courseId: string
  /** The hard rule that blocked the course, e.g. "SR-01"; several are joined: "SR-02/SR-04". */
  rule: string
  detail: string
}

export type PrecheckFailureKind = 'clique' | 'studentLimit' | 'unseatableCourse' | 'roomSlots'

export interface ConflictReport {
  blockedCourseIds: string[]
  affectedStudentIds: string[]
  reasons: ConflictReason[]
}

function uniqueSorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b))
}

function summarizeList(items: readonly string[], limit = 3): string {
  if (items.length <= limit) return items.join(', ')
  return `${items.slice(0, limit).join(', ')} (+${items.length - limit} more)`
}

/** "1 day × 3 slots" */
function describePeriod({ daysCount, slotsPerDay }: Schedule): string {
  const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`
  return `${count(daysCount, 'day')} × ${count(slotsPerDay, 'slot')}`
}

/**
 * Finds out why a course with students `enrolled` fits nowhere in `partial`, by trying every slot
 * of the period with the student rules. A slot that breaks no student rule can only have been ruled
 * out by the classrooms, because the engine found no placement there. So a lack of rooms is never
 * blamed on students who merely have other exams.
 */
function diagnosePlacement(enrolled: readonly string[], partial: Schedule) {
  const validator = new ScheduleConstraintValidator()
  const isEnrolled = new Set(enrolled)
  const shared = partial.assignments.filter((exam) =>
    exam.studentIds.some((studentId) => isEnrolled.has(studentId)),
  )
  const rules = new Set<HardRule>()
  const students = new Set<string>()
  const courses = new Set<string>()
  let studentSlots = 0
  let roomSlots = 0

  for (let day = 0; day < partial.daysCount; day++) {
    const sharedThatDay = shared.filter((exam) => exam.timeSlot.dayIndex === day)
    const sameDay = new Schedule(partial.daysCount, partial.slotsPerDay, sharedThatDay)
    for (let slotIndex = 0; slotIndex < partial.slotsPerDay; slotIndex++) {
      const slot = new TimeSlot(day, slotIndex, '')
      let studentsFree = true
      for (const studentId of enrolled) {
        const student = new Student(studentId)
        const dayIsFull = !validator.checkMaxExamsPerDay(student, day, sameDay)
        const tooClose = !validator.checkNoConsecutiveSlots(student, slot, sameDay)
        if (!dayIsFull && !tooClose) continue

        studentsFree = false
        students.add(studentId)
        const exams = sharedThatDay.filter((exam) => exam.studentIds.includes(studentId))
        for (const exam of exams) courses.add(exam.courseId)
        if (dayIsFull) rules.add('SR-01')
        if (tooClose) {
          const inSameSlot = exams.some((exam) => exam.timeSlot.slotIndex === slotIndex)
          rules.add(inSameSlot ? 'SR-04' : 'SR-02')
        }
      }
      if (studentsFree) roomSlots++
      else studentSlots++
    }
  }
  return {
    rules: uniqueSorted(rules),
    students: uniqueSorted(students),
    courses: uniqueSorted(courses),
    studentSlots,
    roomSlots,
  }
}

/** Students enrolled in at least two of `courses`: the ones who make them conflict. */
function studentsInSeveral(courses: Iterable<Course>): string[] {
  const seen = new Set<string>()
  const several = new Set<string>()
  for (const course of courses) {
    for (const studentId of new Set(course.enrolledStudentIds)) {
      if (seen.has(studentId)) several.add(studentId)
      seen.add(studentId)
    }
  }
  return [...several]
}

/**
 * Builds a structured explanation from the courses the engine could not place, the best
 * partial schedule reached, and any hard-constraint violations observed during validation.
 *
 * Acceptance (D3-6 / SR-08):
 *   - Lists all blocked course IDs (deduplicated, preserving blockedCourses priority order).
 *   - Collects the affected student IDs: those in a violation or whose exams rule out a slot, and
 *     everyone enrolled when the classrooms are the cause.
 *   - Produces at least one readable ConflictReason per blocked course naming the hard rule
 *     (SR-01..SR-05) and explaining why placement failed in the attempted exam period.
 */
export function buildConflictReport(
  blockedCourses: Course[],
  partialSchedule: Schedule,
  violations: ConstraintViolation[],
  precheckFailure?: PrecheckFailureKind,
): ConflictReport {
  const blockedCourseIdSet = new Set<string>()
  const blockedCourseIds: string[] = []
  const blockedById = new Map<string, Course>()

  for (const course of blockedCourses) {
    if (!blockedCourseIdSet.has(course.courseId)) {
      blockedCourseIdSet.add(course.courseId)
      blockedCourseIds.push(course.courseId)
      blockedById.set(course.courseId, course)
    }
  }
  for (const violation of violations) {
    if (!blockedCourseIdSet.has(violation.courseId)) {
      blockedCourseIdSet.add(violation.courseId)
      blockedCourseIds.push(violation.courseId)
    }
  }

  const affectedStudents = new Set<string>()
  const violationsByCourse = new Map<string, ConstraintViolation[]>()

  for (const violation of violations) {
    if (violation.studentId) affectedStudents.add(violation.studentId)
    const list = violationsByCourse.get(violation.courseId)
    if (list) list.push(violation)
    else violationsByCourse.set(violation.courseId, [violation])
  }

  const periodLabel = describePeriod(partialSchedule)
  const reasons: ConflictReason[] = []

  for (const courseId of blockedCourseIds) {
    const courseViolations = violationsByCourse.get(courseId)
    if (courseViolations && courseViolations.length > 0) {
      // Group violations for this course by rule so the user sees one concise entry per rule.
      const byRule = new Map<string, ConstraintViolation[]>()
      for (const violation of courseViolations) {
        const list = byRule.get(violation.rule)
        if (list) list.push(violation)
        else byRule.set(violation.rule, [violation])
      }
      for (const [rule, entries] of byRule.entries()) {
        if (entries.length === 1) {
          reasons.push({ courseId, rule, detail: entries[0].message })
          continue
        }
        const students = uniqueSorted(
          entries.map((e) => e.studentId).filter((id): id is string => id !== null),
        )
        const rooms = uniqueSorted(
          entries.map((e) => e.classroomId).filter((id): id is string => id !== null),
        )
        if (students.length > 0) {
          reasons.push({
            courseId,
            rule,
            detail: `${entries.length} violations affecting ${students.length} student(s) (${summarizeList(students)}): ${entries[0].message}`,
          })
        } else if (rooms.length > 0) {
          reasons.push({
            courseId,
            rule,
            detail: `${entries.length} room violations across ${summarizeList(rooms)}: ${entries[0].message}`,
          })
        } else {
          reasons.push({
            courseId,
            rule,
            detail: `${entries.length} violations: ${entries[0].message}`,
          })
        }
      }
      continue
    }

    // No explicit validator violation was supplied (search exhausted or period bound failed).
    const course = blockedById.get(courseId)
    const enrolled = course ? uniqueSorted(course.enrolledStudentIds) : []

    if (partialSchedule.assignments.length === 0) {
      if (precheckFailure === 'unseatableCourse') {
        for (const studentId of enrolled) affectedStudents.add(studentId)
        reasons.push({
          courseId,
          rule: 'SR-03',
          detail: `No available classroom combination can seat ${enrolled.length} enrolled student(s) in ${periodLabel}.`,
        })
      } else if (precheckFailure === 'roomSlots') {
        for (const studentId of enrolled) affectedStudents.add(studentId)
        reasons.push({
          courseId,
          rule: 'SR-03/SR-05',
          detail: `Not enough classroom slots are available in ${periodLabel} to schedule all ${blockedCourses.length} course(s) without classroom conflicts or capacity violations.`,
        })
      } else if (precheckFailure === 'studentLimit') {
        for (const studentId of studentsInSeveral(blockedById.values())) {
          affectedStudents.add(studentId)
        }
        reasons.push({
          courseId,
          rule: 'SR-01',
          detail: `Part of ${blockedCourses.length} courses taken by the same student, which cannot fit in ${periodLabel} under the max-two-per-day (SR-01) and no-consecutive-slot (SR-02) rules.`,
        })
      } else if (blockedCourses.length > 1) {
        for (const studentId of studentsInSeveral(blockedById.values())) {
          affectedStudents.add(studentId)
        }
        reasons.push({
          courseId,
          rule: 'SR-02',
          detail: `Part of a group of ${blockedCourses.length} mutually conflicting courses that cannot fit in ${periodLabel} under no-consecutive-slot (SR-02) and max-two-per-day (SR-01) rules.`,
        })
      } else {
        for (const studentId of enrolled) affectedStudents.add(studentId)
        reasons.push({
          courseId,
          rule: 'SR-03',
          detail: `No available classroom combination can seat ${enrolled.length} enrolled student(s) in ${periodLabel}.`,
        })
      }
      continue
    }

    // Partial schedule exists: name the student rules and the lack of rooms separately, since
    // each can rule out different slots.
    const cause = diagnosePlacement(enrolled, partialSchedule)
    const slotCount = cause.studentSlots + cause.roomSlots
    if (cause.studentSlots > 0) {
      for (const studentId of cause.students) affectedStudents.add(studentId)
      reasons.push({
        courseId,
        rule: cause.rules.join('/'),
        detail: `${cause.studentSlots} of ${slotCount} slots (${periodLabel}) are ruled out by ${cause.students.length} student(s) (${summarizeList(cause.students)}) with exams in ${summarizeList(cause.courses)}.`,
      })
    }
    if (cause.roomSlots > 0) {
      for (const studentId of enrolled) affectedStudents.add(studentId)
      reasons.push({
        courseId,
        rule: 'SR-03/SR-05',
        detail: `In ${cause.roomSlots} of ${slotCount} slots (${periodLabel}) every student is free, but no free classroom can seat the ${enrolled.length} student(s).`,
      })
    }
  }

  return {
    blockedCourseIds,
    affectedStudentIds: uniqueSorted(affectedStudents),
    reasons,
  }
}

/** Converts the report to a plain object for IPC. */
export function toConflictReportDto(report: ConflictReport): ConflictReportDto {
  return {
    blockedCourseIds: [...report.blockedCourseIds],
    affectedStudentIds: [...report.affectedStudentIds],
    reasons: report.reasons.map((reason) => ({ ...reason })),
  }
}
