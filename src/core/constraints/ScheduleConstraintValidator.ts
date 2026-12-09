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
import { NotImplementedError } from '../../shared/errors'
import { DEFAULT_SCHEDULER_CONFIG, type SchedulerConfig } from '../config/defaults'
import type { Classroom } from '../models/Classroom'
import type { Schedule } from '../models/Schedule'
import type { Student } from '../models/Student'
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
   * Each part of a course split across rooms (T-0 decision D-04) is its own assignment, so it
   * blocks only its own room.
   *
   * The check is stateless: it scans `currentSchedule.assignments` on each call, so the room's
   * (day, slot) occupancy stays correct when the engine adds and removes assignments while
   * backtracking.
   * @returns true when no assignment uses the room at (slot.dayIndex, slot.slotIndex)
   */
  checkRoomAvailable(room: Classroom, slot: TimeSlot, currentSchedule: Schedule): boolean {
    for (const exam of currentSchedule.assignments) {
      if (exam.classroomId !== room.classroomId) continue
      if (exam.timeSlot.dayIndex === slot.dayIndex && exam.timeSlot.slotIndex === slot.slotIndex) {
        return false
      }
    }
    return true
  }

  /**
   * Audits a complete schedule against every hard rule.
   * @param students all students, used to look up each student's exams
   * @param classrooms all rooms, used for capacity checks
   * @returns every violation found; an empty array means the schedule is valid
   */
  validateFullSchedule(
    schedule: Schedule,
    students: Student[],
    classrooms: Classroom[],
  ): ConstraintViolation[] {
    // TODO [D3-5 | Çağrı Taşöz]: Scan every student and room and report each SR-01..SR-05
    // violation. Used by unit tests and by the engine before returning success (SR-08).
    throw new NotImplementedError('D3-5')
  }
}
