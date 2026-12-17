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
import type { Schedule } from '../models/Schedule'
import type { ConstraintViolation } from './ScheduleConstraintValidator'

export interface ConflictReason {
  courseId: string
  /** The hard rule that blocked the course, e.g. "SR-01". */
  rule: string
  detail: string
}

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

/**
 * Builds a structured explanation from the courses the engine could not place, the best
 * partial schedule reached, and any hard-constraint violations observed during validation.
 *
 * Acceptance (D3-6 / SR-08):
 *   - Lists all blocked course IDs (deduplicated, preserving blockedCourses priority order).
 *   - Collects all involved/affected student IDs (from violations or conflicting enrollments).
 *   - Produces at least one readable ConflictReason per blocked course naming the hard rule
 *     (SR-01..SR-05) and explaining why placement failed in the attempted exam period.
 */
export function buildConflictReport(
  blockedCourses: Course[],
  partialSchedule: Schedule,
  violations: ConstraintViolation[],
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

  // Index students already seated in the partial schedule so we can pinpoint which
  // students and placed courses directly block each unplaced course.
  const placedCoursesByStudent = new Map<string, Set<string>>()
  for (const assignment of partialSchedule.assignments) {
    for (const studentId of assignment.studentIds) {
      let courses = placedCoursesByStudent.get(studentId)
      if (!courses) {
        courses = new Set<string>()
        placedCoursesByStudent.set(studentId, courses)
      }
      courses.add(assignment.courseId)
    }
  }

  const periodLabel = `${partialSchedule.daysCount} days × ${partialSchedule.slotsPerDay} slots`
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
      for (const studentId of enrolled) affectedStudents.add(studentId)

      if (blockedCourses.length > 1) {
        reasons.push({
          courseId,
          rule: 'SR-02',
          detail: `Part of a group of ${blockedCourses.length} mutually conflicting courses that cannot fit in ${periodLabel} under no-consecutive-slot (SR-02) and max-two-per-day (SR-01) rules.`,
        })
      } else {
        reasons.push({
          courseId,
          rule: 'SR-03',
          detail: `No available classroom combination can seat ${enrolled.length} enrolled student(s) in ${periodLabel}.`,
        })
      }
      continue
    }

    // Partial schedule exists: diagnose whether student overlap (SR-01/SR-02/SR-04)
    // or room capacity/availability (SR-03/SR-05) prevented placement.
    const conflictingStudents: string[] = []
    const conflictingPlacedCourses = new Set<string>()
    for (const studentId of enrolled) {
      const placed = placedCoursesByStudent.get(studentId)
      if (placed && placed.size > 0) {
        conflictingStudents.push(studentId)
        affectedStudents.add(studentId)
        for (const placedCourseId of placed) {
          if (placedCourseId !== courseId) conflictingPlacedCourses.add(placedCourseId)
        }
      }
    }

    if (conflictingStudents.length > 0) {
      const conflictList = uniqueSorted(conflictingPlacedCourses)
      reasons.push({
        courseId,
        rule: 'SR-01/SR-02',
        detail: `No valid slot remained in ${periodLabel}: ${conflictingStudents.length} student(s) (${summarizeList(conflictingStudents)}) share exams with ${conflictList.length} placed course(s) (${summarizeList(conflictList)}).`,
      })
    } else {
      for (const studentId of enrolled) affectedStudents.add(studentId)
      reasons.push({
        courseId,
        rule: 'SR-03/SR-05',
        detail: `No free classroom with sufficient capacity for ${enrolled.length} student(s) remained in ${periodLabel}.`,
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
