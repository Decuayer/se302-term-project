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
import { buildConflictReport, type ConflictReport } from '../constraints/ConflictReport'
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
    const graph = new ConflictGraph(this.courses)
    graph.build()
    this.orderedCourses = graph.getOrderedCourses(this.config.courseOrdering)
    this.conflictClique = findConflictClique(this.orderedCourses, graph)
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
        // conflicting courses that cannot fit even the largest period.
        const partial = new Schedule(this.daysCount, this.slotsPerDay, this.bestAssignments)
        const searched = this.blockedCourse ? [this.blockedCourse] : []
        const blocked = fits ? searched : this.conflictClique
        return this.failure(buildConflictReport(blocked, partial, []), startedAt)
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
   * Cheap necessary condition for the current period. Courses of the conflict clique pairwise
   * share a student, so on one day they must be config.minSlotGapPerStudent slots apart (SR-02):
   * at most floor((slotsPerDay - 1) / gap) + 1 of them fit a day. When the clique is larger than
   * that times daysCount, no schedule exists and the period can be skipped without a search,
   * which could otherwise take exponential time to prove it.
   */
  protected periodCanFit(): boolean {
    const gap = Math.max(1, this.config.minSlotGapPerStudent)
    const perDay = Math.floor((this.slotsPerDay - 1) / gap) + 1
    return this.conflictClique.length <= perDay * this.daysCount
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
