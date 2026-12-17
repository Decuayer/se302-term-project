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
import {
  DEFAULT_PRIORITY_ORDER,
  type RankingCriterion,
  type SchedulerConfig,
} from '../config/defaults'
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
 * The parts of a candidate's cost, in the priority order of decision D-10 (or user-configured
 * lexicographic order via config.priorityOrder):
 *  - `seats`: seats of its classrooms (D-04: the smallest single fitting room, or the fewest
 *    rooms of a split, come first)
 *  - `day`: exams already on its day (SR-06). An integer on purpose: a difference of variances
 *    carries rounding noise that differs from day to day, which made equal days look unequal
 *    and the search order arbitrary.
 *  - `roomDay` / `roomPeriod`: under 'balanced' (D-10), exams its classrooms already hold on that
 *    day / in the period; under 'minimizeRooms', number of rooms not yet used on that day / in the
 *    period (so already-used rooms come first).
 */
function candidateCost(candidate: CandidateAssignment, load: Load, config: SchedulerConfig) {
  const day = candidate.timeSlot.dayIndex
  const minimizeRooms = config.roomStrategy === 'minimizeRooms'
  let roomDay = 0
  let roomPeriod = 0
  for (const room of candidate.classrooms) {
    const dayUses = load.roomDayUse.get(`${room.classroomId}|${day}`) ?? 0
    const periodUses = load.roomPeriodUse.get(room.classroomId) ?? 0
    if (minimizeRooms) {
      roomDay += dayUses > 0 ? 0 : 1
      roomPeriod += periodUses > 0 ? 0 : 1
    } else {
      roomDay += dayUses
      roomPeriod += periodUses
    }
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

type CandidateCost = ReturnType<typeof candidateCost>

function compareCriterion(
  criterion: RankingCriterion,
  a: CandidateCost,
  b: CandidateCost,
  latestFirst: boolean,
): number {
  switch (criterion) {
    case 'roomFit':
      return a.seats - b.seats
    case 'dayBalance':
      return a.day - b.day
    case 'chronological':
      return latestFirst
        ? b.dayIndex - a.dayIndex || b.slotIndex - a.slotIndex
        : a.dayIndex - b.dayIndex || a.slotIndex - b.slotIndex
    case 'roomDayBalance':
      return a.roomDay - b.roomDay
    case 'roomPeriodBalance':
      return a.roomPeriod - b.roomPeriod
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
 * Orders the candidates of one course for the search, by decision D-10 (15.12.2026) or the
 * user-configured lexicographic priority order (`config.priorityOrder`), below the hard rules.
 * Default D-10 order:
 *  1. roomFit: fewest seats (smallest single room that fits, or fewest rooms of a split, D-04)
 *  2. dayBalance: the lighter day (SR-06)
 *  3. chronological: earlier day and slot (or latest when slotPreference === 'latest')
 *  4. roomDayBalance: room used least on that day (or already used under 'minimizeRooms')
 *  5. roomPeriodBalance: room used least in the period (or already used under 'minimizeRooms')
 *  6. deterministic classroom ID tie-break so every run gives the same schedule.
 */
export function rankCandidates(
  candidates: readonly CandidateAssignment[],
  schedule: Schedule,
  config: SchedulerConfig,
): CandidateAssignment[] {
  const load = measureLoad(schedule)
  const order =
    config.priorityOrder && config.priorityOrder.length > 0
      ? config.priorityOrder
      : DEFAULT_PRIORITY_ORDER
  const latestFirst = config.slotPreference === 'latest'

  return candidates
    .map((candidate) => ({ candidate, cost: candidateCost(candidate, load, config) }))
    .sort(({ cost: a }, { cost: b }) => {
      for (const criterion of order) {
        const diff = compareCriterion(criterion, a, b, latestFirst)
        if (diff !== 0) return diff
      }
      return a.dayIndex - b.dayIndex || a.slotIndex - b.slotIndex || byId(a.rooms, b.rooms)
    })
    .map(({ candidate }) => candidate)
}

/**
 * Overall quality of a complete schedule (lower is better): the variance of exams per day
 * (SR-06) plus the classroom term (busiest classroom under D-10 balanced mode, or distinct
 * classrooms used under minimizeRooms mode).
 * Acceptance: an optimized run scores better than an unoptimized baseline on the sample data.
 */
export function scoreSchedule(schedule: Schedule, config: SchedulerConfig): number {
  const { roomPeriodUse } = measureLoad(schedule)
  const roomMetric =
    config.roomStrategy === 'minimizeRooms'
      ? roomPeriodUse.size
      : Math.max(0, ...roomPeriodUse.values())
  return (
    config.scoringWeights.dayBalance * variance(examsPerDay(schedule)) +
    config.scoringWeights.classroomUsage * roomMetric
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
