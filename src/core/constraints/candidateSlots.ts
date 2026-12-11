/**
 * @file candidateSlots.ts
 * @module core/constraints
 *
 * Responsibility: Generates the (time slot, classrooms) options that are valid for a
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
 * Classrooms (T-0 decision D-04):
 * - If at least one classroom can hold the course, every candidate uses one free classroom,
 *   smallest first within a slot. A slot where all such classrooms are taken has no candidate:
 *   the course is not split just because the big room is busy.
 * - Only when no classroom can hold the course is it split across classrooms of the same slot,
 *   using as few free classrooms as possible. Only one combination is offered per slot, on
 *   purpose: listing every combination grows too fast for the search. See `splitRooms`.
 * @returns candidates in a stable order (day, slot, then the classroom order above, with the
 *          input order as the tie-break); an empty array means the course has no valid
 *          placement (dead end for the engine)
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
 * Yields every valid placement of `course` in (day, slot, classrooms) order. Checks are ordered
 * from the widest to the narrowest, so a failing check skips as much work as possible:
 * classroom capacity once per course, Rule 2 once per day, Rule 1 once per slot, and the
 * classroom overlap once per (slot, classroom).
 */
function* validPlacements(
  course: Course,
  context: CandidateContext,
): Generator<CandidateAssignment, void, undefined> {
  const { schedule, studentsById, validator, config } = context
  const students = [...new Set(course.enrolledStudentIds)].map(
    (studentId) => studentsById.get(studentId) ?? new Student(studentId),
  )
  const roomsInSlot = roomChooser(students.length, context)
  if (!roomsInSlot) return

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
      for (const classrooms of roomsInSlot(timeSlot)) {
        yield { timeSlot, classrooms }
      }
    }
  }
}

/**
 * Decides once per course how its classrooms are chosen (SR-03, D-04), and returns the function
 * that lists the classroom options of one slot (SR-05).
 * @returns null when no slot can ever seat the course
 */
function roomChooser(
  studentCount: number,
  context: CandidateContext,
): ((timeSlot: TimeSlot) => (readonly Classroom[])[]) | null {
  const { schedule, classrooms, validator, config } = context
  const isFree = (room: Classroom, timeSlot: TimeSlot) =>
    validator.checkRoomAvailable(room, timeSlot, schedule)

  // SR-03: one classroom is enough. Smallest first; the sort is stable, so ties keep the input order.
  const singleRooms = classrooms
    .filter((room) => validator.checkRoomCapacity(room, studentCount))
    .sort((a, b) => a.capacity - b.capacity)
  if (singleRooms.length > 0) {
    return (timeSlot) => singleRooms.filter((room) => isFree(room, timeSlot)).map((room) => [room])
  }

  // D-04: no classroom can hold the course on its own, so split it if all classrooms together can.
  if (!config.allowMultiRoomCourses || !validator.checkRoomCapacity(classrooms, studentCount)) {
    return null
  }
  const largestFirst = [...classrooms].sort((a, b) => b.capacity - a.capacity)
  return (timeSlot) => {
    const rooms = splitRooms(
      largestFirst.filter((room) => isFree(room, timeSlot)),
      studentCount,
    )
    return rooms && validator.checkRoomCapacity(rooms, studentCount) ? [rooms] : []
  }
}

/**
 * Picks one combination of free classrooms for a split course (D-04): the largest classrooms
 * until the course fits, which gives the fewest classrooms, then the last one is replaced by
 * the smallest remaining classroom that still seats the rest, so no large classroom is wasted.
 * The engine fills the classrooms in the returned order.
 * @param freeLargestFirst the classrooms free in the slot, largest first (input order on ties)
 * @returns null when the free classrooms together cannot seat the course
 */
function splitRooms(freeLargestFirst: Classroom[], studentCount: number): Classroom[] | null {
  let seated = 0
  let count = 0
  while (count < freeLargestFirst.length && seated < studentCount) {
    seated += freeLargestFirst[count].capacity
    count++
  }
  if (count === 0 || seated < studentCount) return null

  const kept = freeLargestFirst.slice(0, count - 1)
  const rest = studentCount - (seated - freeLargestFirst[count - 1].capacity)
  // The last classroom taken seats the rest, so a smallest one always exists; strict `<` keeps
  // the input order on ties.
  let last = freeLargestFirst[count - 1]
  for (const room of freeLargestFirst.slice(count)) {
    if (room.capacity >= rest && room.capacity < last.capacity) last = room
  }
  return [...kept, last]
}
