/**
 * @file candidateSlots.ts
 * @module core/constraints
 *
 * Responsibility: Generates every (time slot, classroom) option that is valid for a
 * course given the current partial schedule. The engine uses the result both as
 * its value domain and as the MRV measure (fewest candidates first).
 *
 * Owner: Çağrı Taşöz (Constraint Validation) - D3-4
 * Consumers: Alp Salın (ExamSchedulerEngine, D4-2; scoring, D4-4)
 * References: architecture.png (Hard Constraint Checker), SRS SR-01..SR-05
 */
import { getSlotLabel, type SchedulerConfig } from '../config/defaults'
import type { Classroom } from '../models/Classroom'
import type { Course } from '../models/Course'
import type { Schedule } from '../models/Schedule'
import { Student } from '../models/Student'
import { TimeSlot } from '../models/TimeSlot'
import type { ScheduleConstraintValidator } from './ScheduleConstraintValidator'

/** One valid placement option for a course. */
export interface CandidateAssignment {
  timeSlot: TimeSlot
  /** One room, or several in the same slot when no single room can hold the course (D-04). */
  classrooms: readonly Classroom[]
}

export interface CandidateContext {
  schedule: Schedule
  classrooms: Classroom[]
  /** Lookup of students by ID, to check the per-student rules. */
  studentsById: Map<string, Student>
  validator: ScheduleConstraintValidator
  config: SchedulerConfig
}

/**
 * Lists every placement of `course` that satisfies all hard constraints:
 * Rule 1 (SR-02, SR-04) and Rule 2 (SR-01) for every enrolled student, and Rule 3 (SR-03,
 * SR-05) for the classroom. The period is the schedule's, so slots added by relaxation are
 * included.
 *
 * Each candidate uses one classroom. Splitting a course across several classrooms (T-0
 * decision D-04) is not generated yet, so a course larger than every classroom gets no
 * candidates and the engine treats it as a dead end; it never produces an invalid schedule.
 * @returns candidates in a stable order (day, slot, classroom); an empty array means
 *          the course has no valid placement (dead end for the engine)
 */
export function generateCandidateSlots(
  course: Course,
  context: CandidateContext,
): CandidateAssignment[] {
  return Array.from(validPlacements(course, context))
}

/**
 * Number of valid placements, used by the engine for MRV ordering. Applies the same rules as
 * generateCandidateSlots but counts the placements without building the list.
 */
export function countCandidateSlots(course: Course, context: CandidateContext): number {
  let count = 0
  const placements = validPlacements(course, context)
  while (!placements.next().done) count++
  return count
}

/**
 * Yields every valid placement of `course` in (day, slot, classroom) order. Checks are ordered
 * from the widest to the narrowest, so a failing check skips as much work as possible:
 * classroom capacity once per course, Rule 2 once per day, Rule 1 once per slot, and the
 * classroom overlap once per (slot, classroom).
 */
function* validPlacements(
  course: Course,
  context: CandidateContext,
): Generator<CandidateAssignment, void, undefined> {
  const { schedule, classrooms, studentsById, validator, config } = context
  const students = [...new Set(course.enrolledStudentIds)].map(
    (studentId) => studentsById.get(studentId) ?? new Student(studentId),
  )

  // SR-03: capacity does not depend on the slot.
  const fittingRooms = classrooms.filter((room) =>
    validator.checkRoomCapacity(room, students.length),
  )
  if (fittingRooms.length === 0) return

  for (let day = 0; day < schedule.daysCount; day++) {
    // SR-01: depends only on the day.
    if (students.some((student) => !validator.checkMaxExamsPerDay(student, day, schedule))) {
      continue
    }
    for (let slot = 0; slot < schedule.slotsPerDay; slot++) {
      const timeSlot = new TimeSlot(day, slot, getSlotLabel(slot, config.slotLabels))
      // SR-02 and SR-04.
      if (
        students.some((student) => !validator.checkNoConsecutiveSlots(student, timeSlot, schedule))
      ) {
        continue
      }
      for (const room of fittingRooms) {
        // SR-05.
        if (validator.checkRoomAvailable(room, timeSlot, schedule)) {
          yield { timeSlot, classrooms: [room] }
        }
      }
    }
  }
}
