/**
 * @file ExamSchedulerEngine.ts
 * @module core/engine
 *
 * Responsibility: CSP solver that assigns every course exam to a time slot and
 * classroom. Pipeline: conflict graph ordering (D4-1) -> backtracking search with
 * hard-constraint checks (D4-2) -> period relaxation when no solution exists (D4-3)
 * -> soft scoring for value ordering (D4-4). Runs inside the worker thread (D1-4).
 *
 * Owner: Alp Salın (CSP Engine) - D4-2, D4-3, D4-5
 * Collaborators: Çağrı Taşöz (validator, candidates, conflict report)
 * References: uml.png (ExamSchedulerEngine), architecture.png (Worker Thread: CSP Solver Engine),
 *             SRS FR-08, FR-09, SR-01..SR-08, NFR-02
 */
import type { SchedulerPhase, SchedulerProgress } from '../../shared/ipcTypes'
import { DEFAULT_SCHEDULER_CONFIG, getSlotLabel, type SchedulerConfig } from '../config/defaults'
import {
  buildConflictReport,
  type ConflictReport,
  type PrecheckFailureKind,
} from '../constraints/ConflictReport'
import { generateCandidateSlots } from '../constraints/candidateSlots'
import { ScheduleConstraintValidator } from '../constraints/ScheduleConstraintValidator'
import type { Classroom } from '../models/Classroom'
import type { Course } from '../models/Course'
import { ExamAssignment } from '../models/ExamAssignment'
import { Schedule } from '../models/Schedule'
import type { ScheduleResult } from '../models/ScheduleResult'
import type { Student } from '../models/Student'
import { TimeSlot } from '../models/TimeSlot'
import { ConflictGraph } from './ConflictGraph'
import { nextRelaxationStep, type RelaxationStep } from './relaxation'
import { rankCandidates, scoreSchedule } from './scoring'

/** Minimum time between two `searching` progress events, so the IPC channel is not flooded. */
const PROGRESS_INTERVAL_MS = 100

export interface ExamSchedulerEngineOptions {
  students: Student[]
  courses: Course[]
  classrooms: Classroom[]
  daysCount: number
  slotsPerDay: number
  config?: SchedulerConfig
  validator?: ScheduleConstraintValidator
  /** Called periodically so the UI can show progress (FR-09). */
  onProgress?: (progress: SchedulerProgress) => void
  /** Returns true when the user cancelled the run. */
  isCancelled?: () => boolean
}

export class ExamSchedulerEngine {
  protected students: Student[]
  protected courses: Course[]
  protected classrooms: Classroom[]
  protected daysCount: number
  protected slotsPerDay: number
  protected validator: ScheduleConstraintValidator
  protected readonly config: SchedulerConfig
  protected readonly onProgress?: (progress: SchedulerProgress) => void
  protected readonly isCancelled: () => boolean
  /** Period enlargements applied so far, in order (D4-3, reported in ScheduleResult). */
  protected relaxationsApplied: RelaxationStep[] = []

  /** Search state of the current run (set by generateSchedule). */
  protected orderedCourses: Course[] = []
  protected studentsById = new Map<string, Student>()
  /** Number of placements undone, over all periods tried. */
  protected backtrackCount = 0
  protected cancelled = false
  /** Deepest point the search reached in the current period, used for the conflict report. */
  protected bestDepth = 0
  protected bestAssignments: ExamAssignment[] = []
  /** Course picked at that point: the one the search could not get past. */
  protected blockedCourse: Course | null = null
  protected lastProgressAt = 0
  /** Largest group of pairwise conflicting courses found (see periodCanFit). */
  protected conflictClique: Course[] = []
  /** Largest course set taken by a single student (for SR-01 lower bound in periodCanFit). */
  protected busiestStudentCourses: Course[] = []
  /** Courses that cannot fit the classroom pool in any single slot (SR-03). */
  protected unseatableCourses: Course[] = []
  /** Minimum total time slots required by classroom count, seats and room-size thresholds. */
  protected minSlotsNeededByClassrooms = 0
  /** Courses causing the tightest classroom-slot bottleneck (for SR-03/SR-05 conflict reports). */
  protected roomBottleneckCourses: Course[] = []
  /** Cause of the last failed periodCanFit check, or null when the period passed. */
  protected lastPrecheckFailure: PrecheckFailureKind | null = null

  constructor(options: ExamSchedulerEngineOptions) {
    this.students = options.students
    this.courses = options.courses
    this.classrooms = options.classrooms
    this.daysCount = options.daysCount
    this.slotsPerDay = options.slotsPerDay
    this.config = options.config ?? DEFAULT_SCHEDULER_CONFIG
    this.validator = options.validator ?? new ScheduleConstraintValidator(this.config)
    this.onProgress = options.onProgress
    this.isCancelled = options.isCancelled ?? (() => false)
  }

  /**
   * FR-08: generate a schedule that satisfies every hard constraint.
   * @returns success with a valid schedule, or failure with a conflict report (SR-08);
   *          an invalid timetable is never returned as a success
   */
  generateSchedule(): ScheduleResult {
    const startedAt = Date.now()
    // Courses with no registered students need no exam (EMPTY_COURSES_WARNING) and must not
    // occupy classrooms or time slots.
    const schedulableCourses = this.courses.filter((course) => course.registeredCount > 0)
    const graph = new ConflictGraph(schedulableCourses)
    graph.build()
    this.orderedCourses = graph.getOrderedCourses(this.config.courseOrdering)
    this.conflictClique = findConflictClique(this.orderedCourses, graph)
    this.busiestStudentCourses = findBusiestStudentCourses(this.orderedCourses)
    const roomBounds = computeClassroomBounds(
      this.orderedCourses,
      this.classrooms,
      this.config.allowMultiRoomCourses,
    )
    this.unseatableCourses = roomBounds.unseatableCourses
    this.minSlotsNeededByClassrooms = roomBounds.minSlotsNeeded
    this.roomBottleneckCourses = roomBounds.bottleneckCourses
    this.lastPrecheckFailure = null
    this.studentsById = new Map(this.students.map((student) => [student.studentId, student]))
    this.backtrackCount = 0
    this.cancelled = false

    for (;;) {
      const schedule = new Schedule(this.daysCount, this.slotsPerDay)
      this.bestDepth = 0
      this.bestAssignments = []
      this.blockedCourse = null
      const fits = this.periodCanFit()
      if (fits) this.reportProgress('searching', 0, this.searchMessage(), true)

      const solved = fits && this.backtrackSolver(0, schedule)
      if (this.cancelled) return this.failure(null, startedAt)

      if (solved) {
        // SR-08: never return a timetable the validator rejects.
        const violations = this.validator.validateFullSchedule(
          schedule,
          this.students,
          this.classrooms,
        )
        if (violations.length === 0) return this.success(schedule, startedAt)
        const blockedIds = new Set(violations.map((violation) => violation.courseId))
        const blocked = this.orderedCourses.filter((course) => blockedIds.has(course.courseId))
        return this.failure(buildConflictReport(blocked, schedule, violations), startedAt)
      }

      const stepsBefore = this.relaxationsApplied.length
      this.relaxConstraints()
      if (this.relaxationsApplied.length === stepsBefore) {
        // D-03 limits reached: report the course the search could not get past, or the
        // courses responsible for the failed feasibility pre-check.
        const partial = new Schedule(this.daysCount, this.slotsPerDay, this.bestAssignments)
        const searched = this.blockedCourse ? [this.blockedCourse] : []
        const precheckFailure = fits ? undefined : (this.lastPrecheckFailure ?? 'clique')
        const blocked = fits ? searched : this.precheckBlockedCourses(precheckFailure)
        return this.failure(buildConflictReport(blocked, partial, [], precheckFailure), startedAt)
      }
      this.reportProgress(
        'relaxing',
        null,
        `No valid schedule found; trying ${this.daysCount} days × ${this.slotsPerDay} slots…`,
        true,
      )
    }
  }

  /**
   * Recursive backtracking over the ordered courses. At each level the unplaced course with the
   * fewest valid placements is moved to `courseIndex` and placed next (MRV); ties keep the
   * conflict-graph order. A course with no placement left ends the branch at once.
   * @param courseIndex index of the next course to place
   * @param schedule partial schedule, mutated in place and restored on backtrack
   * @returns true when all courses from courseIndex onward were placed
   */
  protected backtrackSolver(courseIndex: number, schedule: Schedule): boolean {
    if (this.isCancelled()) {
      this.cancelled = true
      return false
    }
    const isDeepest = courseIndex > this.bestDepth || this.blockedCourse === null
    if (courseIndex > this.bestDepth) {
      this.bestDepth = courseIndex
      this.bestAssignments = [...schedule.assignments]
      this.reportProgress('searching', this.searchPercent(), this.searchMessage())
    }
    if (courseIndex >= this.orderedCourses.length) return true

    const context = {
      schedule,
      classrooms: this.classrooms,
      studentsById: this.studentsById,
      validator: this.validator,
      config: this.config,
    }
    let pick = courseIndex
    let candidates = generateCandidateSlots(this.orderedCourses[courseIndex], context)
    for (let i = courseIndex + 1; i < this.orderedCourses.length && candidates.length > 0; i++) {
      const options = generateCandidateSlots(this.orderedCourses[i], context)
      if (options.length < candidates.length) {
        pick = i
        candidates = options
      }
    }
    const course = this.orderedCourses[pick]
    this.orderedCourses[pick] = this.orderedCourses[courseIndex]
    this.orderedCourses[courseIndex] = course
    // Later branches reorder the courses again, so remember the pick now for the conflict report.
    if (isDeepest) this.blockedCourse = course
    // Smallest rooms first, then least-constraining value (D-04 amendment, D4-4).
    // Rooms with the same capacity in the same slot are interchangeable for feasibility: if the
    // highest-ranked one cannot lead to a valid schedule, no equal-capacity room in that slot can.
    const triedSlotShapes = new Set<string>()
    for (const candidate of rankCandidates(candidates, schedule, this.config)) {
      const { dayIndex, slotIndex } = candidate.timeSlot
      const shapeKey = `${dayIndex}:${slotIndex}:${candidate.classrooms
        .map((room) => room.capacity)
        .sort((a, b) => a - b)
        .join(',')}`
      if (triedSlotShapes.has(shapeKey)) continue
      triedSlotShapes.add(shapeKey)
      const timeSlot = new TimeSlot(
        dayIndex,
        slotIndex,
        getSlotLabel(slotIndex, this.config.slotLabels),
      )
      const placedBefore = schedule.assignments.length
      schedule.assignments.push(...seatStudents(course, candidate.classrooms, timeSlot))
      if (this.backtrackSolver(courseIndex + 1, schedule)) return true
      // Undo every part of the course, not only the last one (D-04).
      schedule.assignments.length = placedBefore
      this.backtrackCount++
      if (this.cancelled) return false
    }
    return false
  }

  /**
   * Enlarges the exam period (slots per day, then days) without touching SR-01/SR-02.
   */
  protected relaxConstraints(): void {
    if (this.config.allowRelaxation === false) return
    const step = nextRelaxationStep(
      { daysCount: this.daysCount, slotsPerDay: this.slotsPerDay },
      this.config,
    )
    // At the D-03 limits nothing changes; generateSchedule then reports SR-08.
    if (!step) return
    this.daysCount = step.daysCount
    this.slotsPerDay = step.slotsPerDay
    this.relaxationsApplied.push(step)
  }

  /**
   * Cheap sound necessary conditions for the current period (zero false negatives).
   * Rejects periods where no valid schedule can possibly exist so the engine relaxes immediately
   * instead of exhausting exponential backtracking time:
   *   1. SR-03: every active course must be seatable in the classroom pool.
   *   2. SR-03/SR-05: total slots must satisfy minimum room-slots, total seats, and per-size
   *      single-room capacity thresholds.
   *   3. SR-01 + SR-02: the busiest single student can take at most
   *      min(maxExamsPerStudentPerDay, perDayByGap) exams per day.
   *   4. SR-02: pairwise conflicting courses in a clique can place at most perDayByGap per day
   *      (not capped by SR-01 because distinct pairs in a clique may belong to different students).
   */
  protected periodCanFit(): boolean {
    if (this.unseatableCourses.length > 0) {
      this.lastPrecheckFailure = 'unseatableCourse'
      return false
    }
    const totalSlots = this.daysCount * this.slotsPerDay
    if (totalSlots < this.minSlotsNeededByClassrooms) {
      this.lastPrecheckFailure = 'roomSlots'
      return false
    }
    const gap = Math.max(1, this.config.minSlotGapPerStudent)
    const perDayByGap = Math.floor((this.slotsPerDay - 1) / gap) + 1
    const perDayForSingleStudent = Math.min(
      Math.max(0, this.config.maxExamsPerStudentPerDay),
      perDayByGap,
    )
    if (this.busiestStudentCourses.length > perDayForSingleStudent * this.daysCount) {
      this.lastPrecheckFailure = 'studentLimit'
      return false
    }
    if (this.conflictClique.length > perDayByGap * this.daysCount) {
      this.lastPrecheckFailure = 'clique'
      return false
    }
    this.lastPrecheckFailure = null
    return true
  }

  private precheckBlockedCourses(failure: PrecheckFailureKind | undefined): Course[] {
    switch (failure) {
      case 'unseatableCourse':
        return this.unseatableCourses
      case 'roomSlots':
        return this.roomBottleneckCourses.length > 0
          ? this.roomBottleneckCourses
          : this.orderedCourses
      case 'studentLimit':
        return this.busiestStudentCourses
      case 'clique':
      default:
        return this.conflictClique
    }
  }

  /** Sends progress to onProgress, at most once per PROGRESS_INTERVAL_MS unless forced. */
  protected reportProgress(
    phase: SchedulerPhase,
    percent: number | null,
    message: string,
    force = false,
  ): void {
    if (!this.onProgress) return
    const now = Date.now()
    if (!force && now - this.lastProgressAt < PROGRESS_INTERVAL_MS) return
    this.lastProgressAt = now
    this.onProgress({ phase, percent, message })
  }

  private searchPercent(): number {
    const total = this.orderedCourses.length
    return total === 0 ? 100 : Math.round((100 * this.bestDepth) / total)
  }

  private searchMessage(): string {
    return `Searching: ${this.bestDepth} of ${this.orderedCourses.length} exams placed (${this.daysCount} days × ${this.slotsPerDay} slots)…`
  }

  private success(schedule: Schedule, startedAt: number): ScheduleResult {
    return {
      success: true,
      schedule,
      relaxationsApplied: [...this.relaxationsApplied],
      conflictReport: null,
      stats: {
        elapsedMs: Date.now() - startedAt,
        backtrackCount: this.backtrackCount,
        usedClassroomCount: new Set(schedule.assignments.map((exam) => exam.classroomId)).size,
        usedDayCount: new Set(schedule.assignments.map((exam) => exam.timeSlot.dayIndex)).size,
        score: scoreSchedule(schedule, this.config),
      },
    }
  }

  private failure(conflictReport: ConflictReport | null, startedAt: number): ScheduleResult {
    return {
      success: false,
      schedule: null,
      relaxationsApplied: [...this.relaxationsApplied],
      conflictReport,
      stats: {
        elapsedMs: Date.now() - startedAt,
        backtrackCount: this.backtrackCount,
        usedClassroomCount: 0,
        usedDayCount: 0,
        score: null,
      },
    }
  }
}

/**
 * Places `course` in `classrooms` as one ExamAssignment per room, all in `timeSlot` (D-04).
 * The rooms are filled in candidate order, so each student sits in exactly one part: every room
 * takes up to its capacity and the last room takes the rest. With one room, that room gets every
 * student. The candidate generator guarantees that the rooms seat everyone.
 */
function seatStudents(
  course: Course,
  classrooms: readonly Classroom[],
  timeSlot: TimeSlot,
): ExamAssignment[] {
  const studentIds = [...new Set(course.enrolledStudentIds)]
  let next = 0
  return classrooms.map((room, index) => {
    const isLast = index === classrooms.length - 1
    const seats = isLast
      ? studentIds.length - next
      : Math.min(room.capacity, studentIds.length - next)
    const part = studentIds.slice(next, next + seats)
    next += seats
    return new ExamAssignment(course.courseId, room.classroomId, timeSlot, part)
  })
}

/**
 * Greedy estimate of the largest clique (courses that pairwise share a student). Starting from
 * each course in `ordered`, adds every later course adjacent to all chosen ones. A clique found
 * this way may be smaller than the largest one, which only makes periodCanFit less strict.
 */
function findConflictClique(ordered: Course[], graph: ConflictGraph): Course[] {
  let best: Course[] = []
  for (const start of ordered) {
    const clique = [start]
    for (const course of ordered) {
      if (course === start) continue
      if (
        clique.every((member) => graph.getSharedStudentCount(member.courseId, course.courseId) > 0)
      )
        clique.push(course)
    }
    if (clique.length > best.length) best = clique
  }
  return best
}

/** Finds the largest set of active courses enrolled by any single student (for SR-01 pre-check). */
function findBusiestStudentCourses(ordered: Course[]): Course[] {
  const coursesByStudent = new Map<string, Course[]>()
  for (const course of ordered) {
    for (const studentId of new Set(course.enrolledStudentIds)) {
      const list = coursesByStudent.get(studentId)
      if (list) list.push(course)
      else coursesByStudent.set(studentId, [course])
    }
  }
  let busiest: Course[] = []
  for (const list of coursesByStudent.values()) {
    if (list.length > busiest.length) busiest = list
  }
  return busiest
}

interface ClassroomBounds {
  unseatableCourses: Course[]
  minSlotsNeeded: number
  bottleneckCourses: Course[]
}

/**
 * Sound lower bounds on the number of time slots required by classroom count, combined seat
 * capacity, and per-size single-room thresholds (SR-03, SR-05, D-04).
 */
function computeClassroomBounds(
  ordered: Course[],
  classrooms: Classroom[],
  allowMultiRoomCourses: boolean,
): ClassroomBounds {
  if (ordered.length === 0) {
    return { unseatableCourses: [], minSlotsNeeded: 0, bottleneckCourses: [] }
  }
  if (classrooms.length === 0) {
    return { unseatableCourses: [...ordered], minSlotsNeeded: Infinity, bottleneckCourses: [] }
  }

  const capsDesc = classrooms.map((room) => room.capacity).sort((a, b) => b - a)
  const maxCap = capsDesc[0]
  const totalCap = capsDesc.reduce((sum, cap) => sum + cap, 0)

  const unseatableCourses: Course[] = []
  const singleRoomCourses: Course[] = []
  let totalMinRoomSlots = 0
  let totalStudentSeats = 0

  for (const course of ordered) {
    const students = course.registeredCount
    totalStudentSeats += students
    if (students <= maxCap) {
      totalMinRoomSlots += 1
      singleRoomCourses.push(course)
      continue
    }
    if (!allowMultiRoomCourses || students > totalCap) {
      unseatableCourses.push(course)
      continue
    }
    let seated = 0
    let roomsNeeded = 0
    while (roomsNeeded < capsDesc.length && seated < students) {
      seated += capsDesc[roomsNeeded]
      roomsNeeded++
    }
    totalMinRoomSlots += roomsNeeded
  }

  if (unseatableCourses.length > 0) {
    return { unseatableCourses, minSlotsNeeded: Infinity, bottleneckCourses: [] }
  }

  let minSlotsNeeded = Math.max(
    Math.ceil(totalMinRoomSlots / classrooms.length),
    totalCap > 0 ? Math.ceil(totalStudentSeats / totalCap) : 0,
  )
  let bottleneckCourses: Course[] = ordered

  // Because roomChooser never splits a course that fits a single room, every course with
  // threshold <= registeredCount <= maxCap must occupy a room with capacity >= threshold.
  const distinctSizes = [...new Set(singleRoomCourses.map((c) => c.registeredCount))].sort(
    (a, b) => b - a,
  )
  for (const threshold of distinctSizes) {
    const matchingCourses = singleRoomCourses.filter((c) => c.registeredCount >= threshold)
    const matchingRooms = capsDesc.filter((cap) => cap >= threshold).length
    if (matchingRooms === 0) continue
    const neededSlots = Math.ceil(matchingCourses.length / matchingRooms)
    if (neededSlots > minSlotsNeeded) {
      minSlotsNeeded = neededSlots
      bottleneckCourses = matchingCourses
    }
  }

  return { unseatableCourses: [], minSlotsNeeded, bottleneckCourses }
}
