/**
 * @file defaults.ts
 * @module core/config
 *
 * Responsibility: Central place for scheduling parameters and limits. The values are
 * the team decisions of T-0 (07.12.2026), recorded in docs/md/decisions.md.
 *
 * Owner: Whole team (T-0); maintained by Alp Salın (CSP Engine)
 * References: docs/md/decisions.md (D-01..D-04), SRS Sec. 8, SR-01, SR-02, SR-03, SR-05,
 *             docs/md/description.md (5 days x 4 slots example)
 */

import type { RelaxationStepDto } from '../../shared/ipcTypes'

/** Soft-ranking criteria evaluated in lexicographic priority order below the hard constraints. */
export type RankingCriterion =
  'roomFit' | 'dayBalance' | 'chronological' | 'roomDayBalance' | 'roomPeriodBalance'

/** Classroom selection soft strategy (SR-07): D-10 balanced spread vs. minimizing active rooms. */
export type RoomStrategy = 'balanced' | 'minimizeRooms'

/** Variable ordering heuristic used by ConflictGraph before MRV tie-breaking. */
export type CourseOrderingStrategy = 'degreeThenSize' | 'sizeThenDegree' | 'codeAsc'

/** Tie-break direction for the chronological criterion. */
export type SlotPreference = 'earliest' | 'latest'

/** Official D-10 lexicographic priority order (15.12.2026). */
export const DEFAULT_PRIORITY_ORDER: readonly RankingCriterion[] = [
  'roomFit',
  'dayBalance',
  'chronological',
  'roomDayBalance',
  'roomPeriodBalance',
]

export interface SchedulerConfig {
  /** Number of exam days in the period. */
  daysCount: number
  /** Number of exam slots in a single day. */
  slotsPerDay: number
  /**
   * Display label of each default slot (decision D-02); length equals slotsPerDay. Slots
   * added by relaxation have no entry here and are labelled by getSlotLabel.
   */
  slotLabels: string[]
  /** SR-01: hard limit, must never be relaxed. */
  maxExamsPerStudentPerDay: number
  /**
   * SR-02: minimum distance between two exam slots of a student on the same day, measured in
   * slot indexes, never in clock times (D-02). The last slot of a day and the first slot of the
   * next day are not consecutive.
   */
  minSlotGapPerStudent: number
  /** Period growth used by the relaxation engine (D4-3) when no valid schedule exists (D-03). */
  relaxation: {
    maxSlotsPerDay: number
    maxDaysCount: number
    /** Steps in the order they are tried: first add slots per day, then add days. */
    order: RelaxationStepDto['kind'][]
  }
  /**
   * D-04: a course may be split across several classrooms in the same slot, but only when no
   * single classroom can hold all its students. Each part is one ExamAssignment.
   */
  allowMultiRoomCourses: boolean
  /**
   * Weights of the soft goals (D4-4, decision D-10): dayBalance for the spread of exams over the
   * days (SR-06), classroomUsage for a balanced load over the classrooms (SR-07). Room size
   * (D-04) decides first under the default D-10 priority order.
   */
  scoringWeights: {
    dayBalance: number
    classroomUsage: number
  }
  /** Lexicographic order of candidate ranking criteria; defaults to DEFAULT_PRIORITY_ORDER (D-10). */
  priorityOrder?: readonly RankingCriterion[]
  /** Classroom optimization strategy; defaults to 'balanced' (D-10). */
  roomStrategy?: RoomStrategy
  /** ConflictGraph course ordering heuristic; defaults to 'degreeThenSize' (D4-1). */
  courseOrdering?: CourseOrderingStrategy
  /** Preferred direction when chronological ordering breaks ties; defaults to 'earliest'. */
  slotPreference?: SlotPreference
  /** Whether automatic exam-period relaxation is allowed when no schedule fits; defaults to true. */
  allowRelaxation?: boolean
}

/** T-0 defaults; see docs/md/decisions.md for the rationale of each value. */
export const DEFAULT_SCHEDULER_CONFIG: SchedulerConfig = {
  // D-01: 5 days x 4 slots, as in the instructor's example and the Demo Mode timetable.
  daysCount: 5,
  slotsPerDay: 4,
  // D-02
  slotLabels: ['09:00–11:00', '11:30–13:30', '14:00–16:00', '16:30–18:30'],
  // SR-01 and SR-02 are never relaxed.
  maxExamsPerStudentPerDay: 2,
  minSlotGapPerStudent: 2,
  // D-03: up to 6 slots per day first, then up to 10 days; beyond that SR-08 applies.
  relaxation: {
    maxSlotsPerDay: 6,
    maxDaysCount: 10,
    order: ['addSlotPerDay', 'addDay'],
  },
  // D-04
  allowMultiRoomCourses: true,
  scoringWeights: {
    dayBalance: 1,
    classroomUsage: 1,
  },
  priorityOrder: [...DEFAULT_PRIORITY_ORDER],
  roomStrategy: 'balanced',
  courseOrdering: 'degreeThenSize',
  slotPreference: 'earliest',
  allowRelaxation: true,
}

/**
 * Display label of a slot (D-02). Default slots use their configured time range; slots added
 * by relaxation get a generic label such as "Extra slot 5" (1-based).
 * @param slotIndex 0-based slot index within a day
 * @param slotLabels labels of the default slots
 * @throws RangeError when slotIndex is not a non-negative integer
 */
export function getSlotLabel(
  slotIndex: number,
  slotLabels: readonly string[] = DEFAULT_SCHEDULER_CONFIG.slotLabels,
): string {
  if (!Number.isInteger(slotIndex) || slotIndex < 0) {
    throw new RangeError(`Slot index must be a non-negative integer, found ${slotIndex}.`)
  }
  return slotLabels[slotIndex] ?? `Extra slot ${slotIndex + 1}`
}
