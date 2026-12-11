/**
 * @file ScheduleConstraintValidator.ts
 * @module core/constraints
 *
 * Responsibility: Hard-constraint checks used by the CSP engine before every
 * assignment, and a full-schedule audit used by tests and before results are shown.
 *
 * Hard constraints (never relaxed):
 *   Rule 1 (SR-02): a student never has exams in consecutive slots on the same day.
 *   Rule 2 (SR-01): a student has at most two exams per day.
 *   SR-04:          a student never has two exams in the same slot.
 *   Rule 3 (SR-03, SR-05): a room is never over capacity or double-booked.
 *
 * Owner: Çağrı Taşöz (Constraint Validation) - D3-1, D3-2, D3-3, D3-5
 * Consumers: Alp Salın (ExamSchedulerEngine, D4-2)
 * References: uml.png (ScheduleConstraintValidator), architecture.png (Hard Constraint Checker),
 *             docs/md/description.md, SRS SR-01..SR-05, Sec. 7
 */
import { DEFAULT_SCHEDULER_CONFIG, type SchedulerConfig } from '../config/defaults'
import { Classroom } from '../models/Classroom'
import type { ExamAssignment } from '../models/ExamAssignment'
import { Schedule } from '../models/Schedule'
import { Student } from '../models/Student'
import type { TimeSlot } from '../models/TimeSlot'

export type HardRule = 'SR-01' | 'SR-02' | 'SR-03' | 'SR-04' | 'SR-05'

/** A single hard-constraint violation found in a schedule. */
export interface ConstraintViolation {
  rule: HardRule
  courseId: string
  /** Student involved (SR-01, SR-02, SR-04) or null for room rules. */
  studentId: string | null
  /** Room involved (SR-03, SR-05) or null for student rules. */
  classroomId: string | null
  message: string
}

export class ScheduleConstraintValidator {
  constructor(protected readonly config: SchedulerConfig = DEFAULT_SCHEDULER_CONFIG) {}

  /**
   * Rule 1 (SR-02) and SR-04: placing `student` in `slot` must not put them in the same
   * slot as, or a slot adjacent to, another of their exams on the same day.
   *
   * Every existing exam of the student on `slot.dayIndex` must be at least
   * config.minSlotGapPerStudent slots away. Exams on other days never conflict, so the last slot
   * of one day and the first slot of the next day are not consecutive.
   *
   * Distance is measured in slot indexes, never clock times (T-0 decision D-02), so slots added
   * by relaxation (index 4, 5, ...) follow the same rule and `TimeSlot.timeLabel` is ignored.
   *
   * The check is stateless: it scans `currentSchedule.assignments` on each call and finds the
   * student's exams through `ExamAssignment.studentIds`. It therefore stays correct when the
   * engine adds and removes assignments while backtracking.
   * @returns true when the placement is allowed
   */
  checkNoConsecutiveSlots(student: Student, slot: TimeSlot, currentSchedule: Schedule): boolean {
    for (const exam of currentSchedule.assignments) {
      if (exam.timeSlot.dayIndex !== slot.dayIndex) continue
      if (!exam.studentIds.includes(student.studentId)) continue
      const gap = Math.abs(exam.timeSlot.slotIndex - slot.slotIndex)
      if (gap < this.config.minSlotGapPerStudent) return false
    }
    return true
  }

  /**
   * Rule 2 (SR-01): `student` may have at most config.maxExamsPerStudentPerDay exams on `day`.
   * The limit is never relaxed (T-0 decision D-03). Only the day matters, so slots added by
   * relaxation count like any other slot.
   *
   * The student's exams are counted as distinct courses: a course split across rooms (T-0
   * decision D-04) is several assignments but still one exam.
   *
   * The check is stateless: it scans `currentSchedule.assignments` on each call, so the count
   * stays correct when the engine adds and removes assignments while backtracking.
   * @returns true when one more exam on `day` is allowed
   */
  checkMaxExamsPerDay(student: Student, day: number, currentSchedule: Schedule): boolean {
    const coursesThatDay = new Set<string>()
    for (const exam of currentSchedule.assignments) {
      if (exam.timeSlot.dayIndex !== day) continue
      if (!exam.studentIds.includes(student.studentId)) continue
      coursesThatDay.add(exam.courseId)
    }
    return coursesThatDay.size < this.config.maxExamsPerStudentPerDay
  }

  /**
   * Rule 3 (SR-03): the room must seat every student of the exam.
   *
   * With one room, this is also the check for each part of a course split across rooms (T-0
   * decision D-04): every part must fit its own classroom.
   * @returns true when studentCount <= room.capacity
   */
  checkRoomCapacity(room: Classroom, studentCount: number): boolean
  /**
   * Rule 3 (SR-03) for a course split across several rooms in the same slot (T-0 decision D-04):
   * the combined capacity of the rooms must seat every student of the course. Each room is
   * counted once, even if it is listed more than once.
   * @returns true when studentCount <= the combined capacity of the distinct rooms
   */
  checkRoomCapacity(rooms: readonly Classroom[], studentCount: number): boolean
  checkRoomCapacity(roomOrRooms: Classroom | readonly Classroom[], studentCount: number): boolean {
    const rooms: readonly Classroom[] = Array.isArray(roomOrRooms) ? roomOrRooms : [roomOrRooms]
    const capacityById = new Map(rooms.map((room) => [room.classroomId, room.capacity]))
    let combinedCapacity = 0
    for (const capacity of capacityById.values()) combinedCapacity += capacity
    return studentCount <= combinedCapacity
  }

  /**
   * Rule 3 (SR-05): the room must not already host an exam in `slot`.
   *
   * Room occupancy is the schedule's job, so this delegates to `Schedule.isRoomFree`. Each part
   * of a course split across rooms (T-0 decision D-04) is its own assignment, so it blocks only
   * its own room.
   *
   * The check is stateless: the schedule is read on each call, so the room's (day, slot)
   * occupancy stays correct when the engine adds and removes assignments while backtracking.
   * @returns true when no assignment uses the room at (slot.dayIndex, slot.slotIndex)
   */
  checkRoomAvailable(room: Classroom, slot: TimeSlot, currentSchedule: Schedule): boolean {
    return currentSchedule.isRoomFree(room.classroomId, slot.dayIndex, slot.slotIndex)
  }

  /**
   * Audits a complete schedule against every hard rule (SR-01..SR-05). The engine calls it before
   * it returns a schedule as a success (SR-08).
   *
   * Every exam is re-checked with the same checks the candidate generator uses, so the audit and
   * the generator can never disagree. A course is re-checked against the schedule without **all**
   * of its parts: otherwise an exam would clash with itself, and the parts of a course split across
   * rooms (T-0 decision D-04) would count against each other. For SR-05 only the part itself is
   * left out, so two parts of one course in the same room are still a double booking.
   *
   * Violations are reported per course: a clash between two courses gives one violation for
   * each of them. The order follows the schedule, and the schedule is not changed.
   * @param students all students; a student who is not listed is still checked by ID
   * @param classrooms all rooms, used for capacity checks; a room that is not listed has no
   *                   known capacity and is reported under SR-03
   * @returns every violation found; an empty array means the schedule is valid
   */
  validateFullSchedule(
    schedule: Schedule,
    students: Student[],
    classrooms: Classroom[],
  ): ConstraintViolation[] {
    const violations: ConstraintViolation[] = []
    const reported = new Set<string>()
    // A student listed twice, or two parts in one room, give one violation per slot.
    const report = (violation: ConstraintViolation, { dayIndex, slotIndex }: TimeSlot) => {
      const { rule, courseId, studentId, classroomId } = violation
      const key = [rule, courseId, studentId, classroomId, dayIndex, slotIndex].join('|')
      if (reported.has(key)) return
      reported.add(key)
      violations.push(violation)
    }
    const studentsById = new Map(students.map((student) => [student.studentId, student]))
    const roomsById = new Map(classrooms.map((room) => [room.classroomId, room]))
    const { assignments } = schedule
    const scheduleOf = (exams: ExamAssignment[]) =>
      new Schedule(schedule.daysCount, schedule.slotsPerDay, exams)

    for (const courseId of new Set(assignments.map((exam) => exam.courseId))) {
      const others = scheduleOf(assignments.filter((exam) => exam.courseId !== courseId))
      for (const part of assignments.filter((exam) => exam.courseId === courseId)) {
        this.auditRoom(
          part,
          roomsById,
          scheduleOf(assignments.filter((exam) => exam !== part)),
          report,
        )
        for (const studentId of new Set(part.studentIds)) {
          const student = studentsById.get(studentId) ?? new Student(studentId)
          this.auditStudent(student, part, others, report)
        }
      }
    }
    return violations
  }

  /** SR-03 and SR-05 for one part of a course; `others` holds every other assignment. */
  private auditRoom(
    part: ExamAssignment,
    roomsById: Map<string, Classroom>,
    others: Schedule,
    report: (violation: ConstraintViolation, at: TimeSlot) => void,
  ): void {
    const { courseId, classroomId, timeSlot } = part
    const room = roomsById.get(classroomId)
    const seated = part.studentIds.length
    const violation = (rule: HardRule, message: string) =>
      report({ rule, courseId, studentId: null, classroomId, message }, timeSlot)

    // SR-03: each part must fit its own room (D-04).
    if (!room) {
      violation(
        'SR-03',
        `${courseId} uses ${classroomId} at ${placeOf(timeSlot)}, which is not in the classroom list.`,
      )
    } else if (!this.checkRoomCapacity(room, seated)) {
      violation(
        'SR-03',
        `${courseId} seats ${seated} students in ${classroomId} at ${placeOf(timeSlot)}, ` +
          `which holds ${room.capacity}.`,
      )
    }

    // SR-05: only the room ID matters here.
    if (!this.checkRoomAvailable(room ?? new Classroom(classroomId, 0), timeSlot, others)) {
      const sharing = others
        .getExamsByDayAndSlot(timeSlot.dayIndex, timeSlot.slotIndex)
        .filter((exam) => exam.classroomId === classroomId)
        .map((exam) => exam.courseId)
      violation(
        'SR-05',
        `${classroomId} hosts ${courseId} and ${list(sharing)} at ${placeOf(timeSlot)}.`,
      )
    }
  }

  /** SR-01, SR-02 and SR-04 for one student of one part; `others` holds the other courses. */
  private auditStudent(
    student: Student,
    part: ExamAssignment,
    others: Schedule,
    report: (violation: ConstraintViolation, at: TimeSlot) => void,
  ): void {
    const { courseId, timeSlot } = part
    const { studentId } = student
    const violation = (rule: HardRule, message: string) =>
      report({ rule, courseId, studentId, classroomId: null, message }, timeSlot)
    const sameDay = others.assignments.filter(
      (exam) => exam.timeSlot.dayIndex === timeSlot.dayIndex && exam.studentIds.includes(studentId),
    )

    // SR-01
    if (!this.checkMaxExamsPerDay(student, timeSlot.dayIndex, others)) {
      const courses = [courseId, ...new Set(sameDay.map((exam) => exam.courseId))]
      violation(
        'SR-01',
        `${studentId} has ${courses.length} exams on day ${timeSlot.dayIndex + 1} ` +
          `(${list(courses)}); at most ${this.config.maxExamsPerStudentPerDay} are allowed.`,
      )
    }

    // SR-04 (same slot) and SR-02 (too close on the same day)
    if (!this.checkNoConsecutiveSlots(student, timeSlot, others)) {
      const gapTo = (exam: ExamAssignment) => Math.abs(exam.timeSlot.slotIndex - timeSlot.slotIndex)
      const clashing = (inSameSlot: boolean) => [
        ...new Set(
          sameDay
            .filter((exam) => gapTo(exam) < this.config.minSlotGapPerStudent)
            .filter((exam) => (gapTo(exam) === 0) === inSameSlot)
            .map((exam) => exam.courseId),
        ),
      ]
      const sameSlot = clashing(true)
      const nextTo = clashing(false)
      if (sameSlot.length > 0) {
        violation(
          'SR-04',
          `${studentId} has ${courseId} and ${list(sameSlot)} in the same slot ` +
            `(${placeOf(timeSlot)}).`,
        )
      }
      if (nextTo.length > 0) {
        violation(
          'SR-02',
          `${studentId} has ${courseId} at ${placeOf(timeSlot)} too close to ${list(nextTo)}.`,
        )
      }
    }
  }
}

/** "day 2, slot 3": 1-based, for messages. */
function placeOf(slot: TimeSlot): string {
  return `day ${slot.dayIndex + 1}, slot ${slot.slotIndex + 1}`
}

function list(items: string[]): string {
  return items.join(', ')
}
