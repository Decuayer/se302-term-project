/**
 * @file scoring.ts
 * @module core/engine
 *
 * Responsibility: Soft-goal scoring used to choose between valid placements and to
 * compare complete schedules. Lower is better. Soft goals never override hard rules.
 *   SR-06: spread exams evenly across the available days (day load balancing).
 *   SR-07: no larger or more rooms than needed, and a balanced load over the classrooms
 *          (decision D-10, which replaces "prefer a room already in use").
 *
 * Owner: Alp Salın (CSP Engine) - D4-4
 * References: architecture.png (Optimization & Soft Heuristics), SRS SR-06, SR-07
 */
import type { SchedulerConfig } from '../config/defaults'
import type { CandidateAssignment } from '../constraints/candidateSlots'
import type { Schedule } from '../models/Schedule'

/**
 * How the schedule is loaded so far: exams (distinct courses) per day, and exams per classroom
 * on each day and in the whole period. A course split across rooms (D-04) counts once for its
 * day and once for each of its rooms.
 */
interface Load {
  examsPerDay: number[]
  roomDayUse: Map<string, number>
  roomPeriodUse: Map<string, number>
  /** Number of exams placed so far, used to keep the period use below one unit of day use. */
  exams: number
}

function measureLoad(schedule: Schedule): Load {
  const roomDayUse = new Map<string, number>()
  const roomPeriodUse = new Map<string, number>()
  for (const { classroomId, timeSlot } of schedule.assignments) {
    const key = `${classroomId}|${timeSlot.dayIndex}`
    roomDayUse.set(key, (roomDayUse.get(key) ?? 0) + 1)
    roomPeriodUse.set(classroomId, (roomPeriodUse.get(classroomId) ?? 0) + 1)
  }
  return {
    examsPerDay: examsPerDay(schedule),
    roomDayUse,
    roomPeriodUse,
    exams: schedule.assignments.length,
  }
}

/**
 * The parts of a candidate's cost, in the priority order of decision D-10:
 *  - `seats`: seats of its classrooms (D-04: the smallest single fitting room, or the fewest
 *    rooms of a split, come first)
 *  - `day`: exams already on its day (SR-06). An integer on purpose: a difference of variances
 *    carries rounding noise that differs from day to day, which made equal days look unequal
 *    and the search order arbitrary.
 *  - `roomDay` / `roomPeriod`: exams its classrooms already hold on that day / in the period
 *    (SR-07, balanced rooms)
 */
function candidateCost(candidate: CandidateAssignment, load: Load, config: SchedulerConfig) {
  const day = candidate.timeSlot.dayIndex
  let roomDay = 0
  let roomPeriod = 0
  for (const room of candidate.classrooms) {
    roomDay += load.roomDayUse.get(`${room.classroomId}|${day}`) ?? 0
    roomPeriod += load.roomPeriodUse.get(room.classroomId) ?? 0
  }
  const { dayBalance, classroomUsage } = config.scoringWeights
  return {
    seats: candidate.classrooms.reduce((sum, room) => sum + room.capacity, 0),
    day: dayBalance * (load.examsPerDay[day] ?? 0),
    roomDay: classroomUsage * roomDay,
    roomPeriod: classroomUsage * roomPeriod,
    dayIndex: day,
    slotIndex: candidate.timeSlot.slotIndex,
    rooms: candidate.classrooms.map((room) => room.classroomId).join(','),
  }
}

/**
 * Soft cost of adding `candidate` to `schedule` (lower is better), as one number: the exams
 * already on its day (SR-06) plus the room term (SR-07). The room term counts the exams the candidate's classrooms
 * already hold on that day, plus their exams in the whole period scaled below one, so the day
 * use decides first. rankCandidates applies the same terms in strict priority order (D-10).
 */
export function scoreCandidate(
  candidate: CandidateAssignment,
  schedule: Schedule,
  config: SchedulerConfig,
): number {
  const cost = candidateCost(candidate, measureLoad(schedule), config)
  const load = schedule.assignments.length
  return cost.day + cost.roomDay + cost.roomPeriod / (load + 1)
}

const byId = new Intl.Collator('en', { numeric: true }).compare

/**
 * Orders the candidates of one course for the search, by decision D-10 (15.12.2026), in this
 * priority order below the hard constraints:
 *  1. fewest seats: the smallest single room that fits, or the fewest rooms of a split (D-04)
 *  2. the lighter day, so exams spread evenly over the period (SR-06); between equally light
 *     days, the earlier day and slot, as the generator lists them
 *  3. within one time slot, the room used least on that day, then least in the whole period
 *     (SR-07, balanced rooms; replaces "prefer a room already in use" of the D-04 amendment)
 *  4. the classroom ID, so every run gives the same schedule
 * The room rules choose between rooms of the same slot, never the day: letting them pick the
 * day scrambles the order of the days and, on tightly conflicting data such as the sample,
 * leads the search into very long backtracking.
 * With both weights 0 only the seats, the period order and the IDs decide (the baseline).
 */
export function rankCandidates(
  candidates: readonly CandidateAssignment[],
  schedule: Schedule,
  config: SchedulerConfig,
): CandidateAssignment[] {
  const load = measureLoad(schedule)
  return candidates
    .map((candidate) => ({ candidate, cost: candidateCost(candidate, load, config) }))
    .sort(
      ({ cost: a }, { cost: b }) =>
        a.seats - b.seats ||
        a.day - b.day ||
        a.dayIndex - b.dayIndex ||
        a.slotIndex - b.slotIndex ||
        a.roomDay - b.roomDay ||
        a.roomPeriod - b.roomPeriod ||
        byId(a.rooms, b.rooms),
    )
    .map(({ candidate }) => candidate)
}

/**
 * Overall quality of a complete schedule (lower is better): the variance of exams per day
 * (SR-06) plus the exams held by the busiest classroom (SR-07, balanced rooms, D-10).
 * Acceptance: an optimized run scores better than an unoptimized baseline on the sample data.
 */
export function scoreSchedule(schedule: Schedule, config: SchedulerConfig): number {
  const { roomPeriodUse } = measureLoad(schedule)
  const busiestRoom = Math.max(0, ...roomPeriodUse.values())
  return (
    config.scoringWeights.dayBalance * variance(examsPerDay(schedule)) +
    config.scoringWeights.classroomUsage * busiestRoom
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
