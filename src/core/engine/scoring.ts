/**
 * @file scoring.ts
 * @module core/engine
 *
 * Responsibility: Soft-goal scoring used to choose between valid placements and to
 * compare complete schedules. Lower is better. Soft goals never override hard rules.
 *   SR-06: spread exams evenly across the available days (day load balancing).
 *   SR-07: avoid unnecessary classroom usage (classroom minimization).
 *
 * Owner: Alp Salın (CSP Engine) - D4-4
 * References: architecture.png (Optimization & Soft Heuristics), SRS SR-06, SR-07
 */
import type { SchedulerConfig } from '../config/defaults'
import type { CandidateAssignment } from '../constraints/candidateSlots'
import type { Schedule } from '../models/Schedule'

/**
 * Cost of adding `candidate` to `schedule`; used to order values (least-constraining first).
 * The course counts once for its day, and each of its rooms that is not used yet adds to the
 * room cost (a split course, D-04, may use several).
 */
export function scoreCandidate(
  candidate: CandidateAssignment,
  schedule: Schedule,
  config: SchedulerConfig,
): number {
  const before = examsPerDay(schedule)
  const after = [...before]
  const day = candidate.timeSlot.dayIndex
  while (after.length <= day) after.push(0)
  after[day] += 1
  const balanceCost = variance(after) - variance(before)

  const usedRooms = new Set(schedule.assignments.map((assignment) => assignment.classroomId))
  const roomCost = candidate.classrooms.filter((room) => !usedRooms.has(room.classroomId)).length

  return (
    config.scoringWeights.dayBalance * balanceCost + config.scoringWeights.classroomUsage * roomCost
  )
}

/**
 * Orders the candidates of one course for the search (least-constraining value first).
 * Room size decides first (T-0 decision D-04, amendment of 11.12.2026): the candidate whose
 * classrooms offer the fewest seats comes first, so large rooms stay free for large courses.
 * Only candidates with the same number of seats are ordered by scoreCandidate, which prefers a
 * room already in use (SR-07) and the lighter day (SR-06). The sort is stable, so full ties keep
 * the generator's (day, slot, classroom) order and the run stays deterministic.
 */
export function rankCandidates(
  candidates: readonly CandidateAssignment[],
  schedule: Schedule,
  config: SchedulerConfig,
): CandidateAssignment[] {
  return candidates
    .map((candidate) => ({
      candidate,
      seats: candidate.classrooms.reduce((sum, room) => sum + room.capacity, 0),
      cost: scoreCandidate(candidate, schedule, config),
    }))
    .sort((a, b) => a.seats - b.seats || a.cost - b.cost)
    .map(({ candidate }) => candidate)
}

/**
 * Overall quality of a complete schedule.
 * Acceptance: an optimized run scores better than an unoptimized baseline on the sample data.
 */
export function scoreSchedule(schedule: Schedule, config: SchedulerConfig): number {
  const usedRooms = new Set(schedule.assignments.map((assignment) => assignment.classroomId))
  return (
    config.scoringWeights.dayBalance * variance(examsPerDay(schedule)) +
    config.scoringWeights.classroomUsage * usedRooms.size
  )
}

/**
 * Number of exams (distinct courses) on each day of the period. A course split across rooms
 * (D-04) counts once.
 */
function examsPerDay(schedule: Schedule): number[] {
  const coursesByDay: Set<string>[] = Array.from({ length: schedule.daysCount }, () => new Set())
  for (const assignment of schedule.assignments) {
    const day = assignment.timeSlot.dayIndex
    while (coursesByDay.length <= day) coursesByDay.push(new Set())
    coursesByDay[day].add(assignment.courseId)
  }
  return coursesByDay.map((courses) => courses.size)
}

/** Population variance; 0 for an empty list. */
function variance(values: number[]): number {
  if (values.length === 0) return 0
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length
}
