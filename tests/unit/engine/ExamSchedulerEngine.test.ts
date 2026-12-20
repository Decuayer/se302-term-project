/**
 * Unit tests for the scheduling engine.
 * Owner: Alp Salın - D4-1, D4-2, D4-3, D4-4. The D4-5 target is in performance.test.ts, and the
 * D4-6 stress tests are in stress.test.ts.
 */
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SCHEDULER_CONFIG,
  getSlotLabel,
  type SchedulerConfig,
} from '../../../src/core/config/defaults'
import { ConflictGraph } from '../../../src/core/engine/ConflictGraph'
import { ExamSchedulerEngine } from '../../../src/core/engine/ExamSchedulerEngine'
import { nextRelaxationStep, type RelaxationStep } from '../../../src/core/engine/relaxation'
import { rankCandidates, scoreCandidate, scoreSchedule } from '../../../src/core/engine/scoring'
import { Classroom } from '../../../src/core/models/Classroom'
import { Course } from '../../../src/core/models/Course'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { TimeSlot } from '../../../src/core/models/TimeSlot'
import { ScheduleConstraintValidator } from '../../../src/core/constraints/ScheduleConstraintValidator'
import { Student } from '../../../src/core/models/Student'
import { toSchedulerRunResponse } from '../../../src/main/ipc/scheduleMapping'
import { handleRunRequest, toRunResponse } from '../../../src/main/workers/schedulerWorker'
import type { SchedulerProgress, WorkerResponse } from '../../../src/shared/ipcTypes'
import { readSampleData } from '../../helpers/fakeConstraints'
import { SAMPLE_COUNTS, SAMPLE_FILES } from '../../helpers/sampleData'

// The engine uses the real candidate generator (D3-4), full-schedule audit (D3-5),
// and conflict report (D3-6).

beforeEach(() => {
  vi.restoreAllMocks()
})

/** The real full-schedule audit (D3-5) with the default rules. */
function audit(schedule: Schedule, classrooms: Classroom[]) {
  return new ScheduleConstraintValidator().validateFullSchedule(schedule, [], classrooms)
}

/** Runs the engine on the sample data with the default 5 days × 4 slots. */
function runOnSample(
  overrides: Partial<ConstructorParameters<typeof ExamSchedulerEngine>[0]> = {},
) {
  const data = readSampleData()
  const engine = new ExamSchedulerEngine({
    ...data,
    daysCount: DEFAULT_SCHEDULER_CONFIG.daysCount,
    slotsPerDay: DEFAULT_SCHEDULER_CONFIG.slotsPerDay,
    ...overrides,
  })
  return { data, result: engine.generateSchedule() }
}

/** Three courses that all share one student. */
function triangle(): { students: Student[]; courses: Course[]; classrooms: Classroom[] } {
  return {
    students: [new Student('s1', ['A', 'B', 'C'])],
    courses: ['A', 'B', 'C'].map((id) => new Course(id, id, ['s1'])),
    classrooms: [new Classroom('R1', 10)],
  }
}

/**
 * Minimal reader for the sample attendance file (course code line, then a bracketed student
 * list). The real parser is D2-3; this keeps the D4-1 test independent of it.
 */
function readSampleAttendance(): Course[] {
  const lines = readFileSync(SAMPLE_FILES.attendance, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  const courses: Course[] = []
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const studentIds = [...lines[i + 1].matchAll(/'([^']+)'/g)].map((m) => m[1])
    courses.push(new Course(lines[i], lines[i], studentIds))
  }
  return courses
}

/** Exposes the protected relaxation state for tests. */
class RelaxationProbe extends ExamSchedulerEngine {
  relax(): void {
    this.relaxConstraints()
  }
  get period() {
    return { daysCount: this.daysCount, slotsPerDay: this.slotsPerDay }
  }
  get steps(): RelaxationStep[] {
    return this.relaxationsApplied
  }
}

function exam(courseId: string, classroomId: string, day: number, slot: number): ExamAssignment {
  return new ExamAssignment(courseId, classroomId, new TimeSlot(day, slot, ''), [])
}

describe('ConflictGraph [D4-1]', () => {
  it('builds a 20-node graph from the sample attendance data', () => {
    const courses = readSampleAttendance()
    const graph = new ConflictGraph(courses)
    graph.build()

    expect(courses).toHaveLength(SAMPLE_COUNTS.courses)
    for (const course of courses) {
      // every course is a node; neighbors are other sample courses, never itself
      const neighbors = graph.getNeighbors(course.courseId)
      expect(neighbors).not.toContain(course.courseId)
      expect(graph.getDegree(course.courseId)).toBe(neighbors.length)
      for (const other of neighbors) {
        const shared = course.enrolledStudentIds.filter((id) =>
          courses.find((c) => c.courseId === other)!.enrolledStudentIds.includes(id),
        ).length
        expect(shared).toBeGreaterThan(0)
        expect(graph.getSharedStudentCount(course.courseId, other)).toBe(shared)
        expect(graph.getSharedStudentCount(other, course.courseId)).toBe(shared)
      }
    }
  })

  it('has exactly the 20 sample courses as nodes and an edge for every pair sharing a student', () => {
    const courses = readSampleAttendance()
    const graph = new ConflictGraph(courses)
    graph.build()

    const ordered = graph.getOrderedCourses().map((c) => c.courseId)
    expect(new Set(ordered).size).toBe(SAMPLE_COUNTS.courses)
    expect([...ordered].sort()).toEqual(courses.map((c) => c.courseId).sort())
    // all pairs, not only listed neighbours, so a missing edge is caught too
    for (const a of courses) {
      for (const b of courses) {
        if (a === b) continue
        const shared = a.enrolledStudentIds.filter((id) => b.enrolledStudentIds.includes(id))
        expect(graph.getSharedStudentCount(a.courseId, b.courseId)).toBe(shared.length)
      }
    }
    // in the sample every pair of courses shares a student: a complete graph
    for (const course of courses) expect(graph.getDegree(course.courseId)).toBe(19)
  })

  it('links courses in a small hand-built chain', () => {
    // consecutive courses share one student
    const courses = Array.from({ length: 5 }, (_, i) => {
      const id = `C${i + 1}`
      return new Course(id, id, [`S${i}`, `S${i + 1}`])
    })
    const graph = new ConflictGraph(courses)
    graph.build()

    expect(graph.getNeighbors('C1')).toEqual(['C2'])
    expect(graph.getNeighbors('C2').sort()).toEqual(['C1', 'C3'])
    expect(graph.getSharedStudentCount('C1', 'C2')).toBe(1)
    expect(graph.getSharedStudentCount('C1', 'C3')).toBe(0)
  })

  it('counts a student listed twice in one course only once', () => {
    const graph = new ConflictGraph([
      new Course('A', 'A', ['s1', 's1']),
      new Course('B', 'B', ['s1']),
    ])
    graph.build()

    expect(graph.getSharedStudentCount('A', 'B')).toBe(1)
  })

  it('weights edges by the number of shared students', () => {
    const graph = new ConflictGraph([
      new Course('A', 'A', ['s1', 's2', 's3']),
      new Course('B', 'B', ['s1', 's2']),
    ])
    graph.build()

    expect(graph.getSharedStudentCount('A', 'B')).toBe(2)
    expect(graph.getSharedStudentCount('B', 'A')).toBe(2)
  })

  it('keeps courses without conflicts as isolated nodes', () => {
    const graph = new ConflictGraph([new Course('A', 'A', ['s1']), new Course('B', 'B', ['s2'])])
    graph.build()

    expect(graph.getNeighbors('A')).toEqual([])
    expect(graph.getDegree('A')).toBe(0)
  })

  it('orders courses deterministically by degree, size and code', () => {
    const courses = [
      new Course('C', 'C', ['s1']),
      new Course('A', 'A', ['s1', 's2']),
      new Course('B', 'B', ['s2', 's3', 's4']),
      new Course('D', 'D', ['s9']),
    ]
    const graph = new ConflictGraph(courses)
    graph.build()

    // degree: A=2, B=1, C=1, D=0; B and C tie on degree, then size, then course code decide
    const first = graph.getOrderedCourses().map((c) => c.courseId)
    const reversedInput = new ConflictGraph([...courses].reverse())
    reversedInput.build()

    expect(first).toEqual(['A', 'B', 'C', 'D'])
    expect(reversedInput.getOrderedCourses().map((c) => c.courseId)).toEqual(first)
  })

  it('puts the larger course first on a degree tie, even when its code sorts later', () => {
    const courses = [new Course('A', 'A', ['s1']), new Course('Z', 'Z', ['s1', 's2', 's3'])]
    const graph = new ConflictGraph(courses)
    graph.build()

    expect(graph.getDegree('A')).toBe(graph.getDegree('Z'))
    expect(graph.getOrderedCourses().map((c) => c.courseId)).toEqual(['Z', 'A'])
  })
})

describe('ExamSchedulerEngine.generateSchedule [D4-2]', () => {
  it('produces a schedule with zero hard-constraint violations on the sample data', () => {
    const { data, result } = runOnSample()

    expect(result.success).toBe(true)
    const schedule = result.schedule!
    expect(audit(schedule, data.classrooms)).toEqual([])
    // every course is placed exactly once (no course of the sample needs a split)
    expect(schedule.assignments.map((e) => e.courseId).sort()).toEqual(
      data.courses.map((c) => c.courseId).sort(),
    )
    // every pair of sample courses shares a student, so SR-02 allows at most 3 exams per day
    // (slots 0, 2, 4): 20 exams need 7 days × 6 slots, reached by relaxation (D-03)
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 7, slotsPerDay: 6 })
    expect(result.conflictReport).toBeNull()
    expect(result.stats.score).toBeTypeOf('number')
    expect(result.stats.usedDayCount).toBeGreaterThan(0)
  })

  it('labels every slot with getSlotLabel (D-02)', () => {
    const { result } = runOnSample()

    const labels = new Set<string>()
    for (const exam of result.schedule!.assignments) {
      expect(exam.timeSlot.timeLabel).toBe(
        getSlotLabel(exam.timeSlot.slotIndex, DEFAULT_SCHEDULER_CONFIG.slotLabels),
      )
      labels.add(exam.timeSlot.timeLabel)
    }
    // the period was enlarged to 6 slots, so the added slots carry generic labels
    expect(labels.has('Extra slot 5')).toBe(true)
  })

  it('is deterministic', () => {
    const first = runOnSample().result.schedule!.toDto()
    const second = runOnSample().result.schedule!.toDto()

    expect(second).toEqual(first)
  })

  it('never returns an invalid timetable as a success (SR-08)', () => {
    vi.spyOn(ScheduleConstraintValidator.prototype, 'validateFullSchedule').mockReturnValue([
      {
        rule: 'SR-01',
        courseId: 'CourseCode_01',
        studentId: 'Std_ID_001',
        classroomId: null,
        message: 'three exams on one day',
      },
    ])
    const { result } = runOnSample()

    expect(result.success).toBe(false)
    expect(result.schedule).toBeNull()
    expect(result.conflictReport?.blockedCourseIds).toEqual(['CourseCode_01'])
    expect(result.stats.score).toBeNull()
  })

  it('reports searching progress during the search (FR-09)', () => {
    const events: SchedulerProgress[] = []
    runOnSample({ onProgress: (progress) => events.push(progress) })

    const searching = events.filter((e) => e.phase === 'searching')
    expect(searching.length).toBeGreaterThan(0)
    for (const event of searching) {
      expect(event.percent).not.toBeNull()
      expect(event.percent).toBeGreaterThanOrEqual(0)
      expect(event.percent).toBeLessThanOrEqual(100)
    }
  })

  it('stops when the run is cancelled', () => {
    let calls = 0
    const { result } = runOnSample({ isCancelled: () => ++calls > 5 })

    expect(result.success).toBe(false)
    expect(result.schedule).toBeNull()
    expect(result.conflictReport).toBeNull()
    // the search stops at the first check that returns true: no further work is done
    expect(calls).toBe(6)
  })

  it('backtracks and still finds a valid schedule in the requested period', () => {
    // found by a small random search: the first choices fail, so assignments must be undone
    const enrolment: [string, string[]][] = [
      ['C0', ['s0', 's2']],
      ['C1', ['s2', 's4']],
      ['C2', ['s0', 's1', 's2', 's3']],
      ['C3', ['s1']],
      ['C4', ['s0', 's1', 's4']],
    ]
    const courses = enrolment.map(([id, students]) => new Course(id, id, students))
    const classrooms = [new Classroom('R1', 10)]
    const result = new ExamSchedulerEngine({
      students: [],
      courses,
      classrooms,
      daysCount: 2,
      slotsPerDay: 3,
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.relaxationsApplied).toEqual([])
    expect(result.stats.backtrackCount).toBeGreaterThan(0)
    // undone assignments leave no trace: each course exactly once, no violation
    expect(result.schedule!.assignments.map((e) => e.courseId).sort()).toEqual(
      enrolment.map(([id]) => id),
    )
    expect(audit(result.schedule!, classrooms)).toEqual([])
  })

  it('undoes every assignment when the search fails', () => {
    // A 4-cycle on 1 day × 4 slots with 1 room passes every sound pre-check (clique = 2, max per
    // student = 2, 4 courses <= 4 room-slots) yet has no valid placement, so the search runs and
    // has to backtrack out completely.
    const roots: Schedule[] = []
    class UndoProbe extends ExamSchedulerEngine {
      protected override backtrackSolver(courseIndex: number, schedule: Schedule): boolean {
        if (courseIndex === 0) roots.push(schedule)
        return super.backtrackSolver(courseIndex, schedule)
      }
    }
    const oneDay: SchedulerConfig = {
      ...DEFAULT_SCHEDULER_CONFIG,
      relaxation: { ...DEFAULT_SCHEDULER_CONFIG.relaxation, maxSlotsPerDay: 4, maxDaysCount: 1 },
    }
    const ring = [
      new Course('A', 'A', ['ab', 'da']),
      new Course('B', 'B', ['ab', 'bc']),
      new Course('C', 'C', ['bc', 'cd']),
      new Course('D', 'D', ['cd', 'da']),
    ]
    const result = new UndoProbe({
      students: [],
      courses: ring,
      classrooms: [new Classroom('R1', 10)],
      daysCount: 1,
      slotsPerDay: 4,
      config: oneDay,
    }).generateSchedule()

    expect(result.success).toBe(false)
    expect(result.schedule).toBeNull()
    expect(result.conflictReport).not.toBeNull()
    expect(result.stats.backtrackCount).toBeGreaterThan(0)
    expect(roots).toHaveLength(1)
    expect(roots[0].assignments).toEqual([])
  })

  it('produces a result that crosses the worker and IPC boundary with classrooms and studentIds', () => {
    const data = readSampleData()
    const payload = {
      studentIds: data.students.map((s) => s.studentId),
      courses: data.courses.map((c) => ({
        courseId: c.courseId,
        enrolledStudentIds: [...c.enrolledStudentIds],
      })),
      classrooms: data.classrooms.map((r) => ({
        classroomId: r.classroomId,
        capacity: r.capacity,
      })),
      daysCount: 5,
      slotsPerDay: 4,
    }
    const response = toSchedulerRunResponse(toRunResponse(runOnSample().result), payload)

    expect(response.success).toBe(true)
    expect(response.schedule!.assignments).toHaveLength(SAMPLE_COUNTS.courses)
    expect(response.classrooms).toHaveLength(SAMPLE_COUNTS.classrooms)
    expect(response.studentIds).toHaveLength(SAMPLE_COUNTS.students)
    // plain data only: structured cloning (IPC and worker messages) keeps it unchanged
    expect(structuredClone(response)).toEqual(response)
  })

  it('returns success with an empty schedule when there are no courses', () => {
    const result = new ExamSchedulerEngine({
      students: [],
      courses: [],
      classrooms: [],
      daysCount: 5,
      slotsPerDay: 4,
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.schedule!.assignments).toEqual([])
  })

  it('posts searching progress from the engine through the worker before the result', () => {
    const data = readSampleData()
    const messages: WorkerResponse[] = []
    handleRunRequest(
      {
        studentIds: data.students.map((s) => s.studentId),
        courses: data.courses.map((c) => ({
          courseId: c.courseId,
          enrolledStudentIds: c.enrolledStudentIds,
        })),
        classrooms: data.classrooms.map((r) => ({
          classroomId: r.classroomId,
          capacity: r.capacity,
        })),
        daysCount: 5,
        slotsPerDay: 4,
      },
      (message) => messages.push(message),
    )

    const resultIndex = messages.findIndex((m) => m.type === 'result')
    const engineSearching = messages.findIndex(
      (m) =>
        m.type === 'progress' &&
        m.payload.phase === 'searching' &&
        m.payload.message.includes('exams placed'),
    )
    expect(resultIndex).toBeGreaterThan(-1)
    expect(engineSearching).toBeGreaterThan(-1)
    expect(engineSearching).toBeLessThan(resultIndex)
    const result = messages[resultIndex]
    expect(result.type === 'result' && result.payload.success).toBe(true)
  })
})

describe('relaxation [D4-3]', () => {
  const config = DEFAULT_SCHEDULER_CONFIG

  it('adds slots per day before adding days', () => {
    expect(nextRelaxationStep({ daysCount: 5, slotsPerDay: 4 }, config)).toEqual({
      kind: 'addSlotPerDay',
      daysCount: 5,
      slotsPerDay: 5,
    })
    expect(nextRelaxationStep({ daysCount: 5, slotsPerDay: 6 }, config)).toEqual({
      kind: 'addDay',
      daysCount: 6,
      slotsPerDay: 6,
    })
  })

  it('walks from the default period to the D-03 limit in 7 steps', () => {
    const steps: RelaxationStep[] = []
    let period = { daysCount: config.daysCount, slotsPerDay: config.slotsPerDay }
    for (
      let step = nextRelaxationStep(period, config);
      step;
      step = nextRelaxationStep(period, config)
    ) {
      steps.push(step)
      period = step
    }

    expect(steps.map((s) => s.kind)).toEqual([
      'addSlotPerDay',
      'addSlotPerDay',
      'addDay',
      'addDay',
      'addDay',
      'addDay',
      'addDay',
    ])
    expect(period).toMatchObject({ daysCount: 10, slotsPerDay: 6 })
  })

  it('returns null at the configured limits', () => {
    expect(nextRelaxationStep({ daysCount: 10, slotsPerDay: 6 }, config)).toBeNull()
    // a period already beyond the limits is never enlarged further
    expect(nextRelaxationStep({ daysCount: 12, slotsPerDay: 8 }, config)).toBeNull()
  })

  it('follows the configured order', () => {
    const daysFirst: SchedulerConfig = {
      ...config,
      relaxation: { ...config.relaxation, order: ['addDay', 'addSlotPerDay'] },
    }
    expect(nextRelaxationStep({ daysCount: 5, slotsPerDay: 4 }, daysFirst)?.kind).toBe('addDay')
  })

  it('relaxConstraints enlarges the engine period and records each step', () => {
    const engine = new RelaxationProbe({
      students: [],
      courses: [],
      classrooms: [],
      daysCount: 5,
      slotsPerDay: 5,
    })
    engine.relax()
    engine.relax()

    expect(engine.period).toEqual({ daysCount: 6, slotsPerDay: 6 })
    expect(engine.steps.map((s) => s.kind)).toEqual(['addSlotPerDay', 'addDay'])
  })

  it('relaxConstraints changes nothing at the limit', () => {
    const engine = new RelaxationProbe({
      students: [],
      courses: [],
      classrooms: [],
      daysCount: 10,
      slotsPerDay: 6,
    })
    engine.relax()

    expect(engine.period).toEqual({ daysCount: 10, slotsPerDay: 6 })
    expect(engine.steps).toEqual([])
  })

  it('finds a solution for a period that is initially too small', () => {
    // SR-01/SR-02 allow at most 2 of the 3 conflicting exams per day, so one day never suffices
    const events: SchedulerProgress[] = []
    const result = new ExamSchedulerEngine({
      ...triangle(),
      daysCount: 1,
      slotsPerDay: 1,
      onProgress: (progress) => events.push(progress),
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.relaxationsApplied.map((s) => s.kind)).toEqual([
      'addSlotPerDay',
      'addSlotPerDay',
      'addSlotPerDay',
      'addSlotPerDay',
      'addSlotPerDay',
      'addDay',
    ])
    expect(result.schedule!.daysCount).toBe(2)
    expect(result.schedule!.slotsPerDay).toBe(6)
    expect(events.some((e) => e.phase === 'relaxing')).toBe(true)
    // slots added by relaxation get a generic label (D-02)
    const labels = result.schedule!.assignments.map((e) => e.timeSlot.timeLabel)
    expect(labels.every((label) => label !== '')).toBe(true)
  })

  it('reports SR-08 with a conflict report at the D-03 limit', () => {
    // 50 students never fit a 40-seat room, whatever the period
    const result = new ExamSchedulerEngine({
      students: [],
      courses: [
        new Course(
          'BIG',
          'BIG',
          Array.from({ length: 50 }, (_, i) => `s${i}`),
        ),
      ],
      classrooms: [new Classroom('R1', 40)],
      daysCount: 5,
      slotsPerDay: 4,
    }).generateSchedule()

    expect(result.success).toBe(false)
    expect(result.schedule).toBeNull()
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 10, slotsPerDay: 6 })
    expect(result.conflictReport?.blockedCourseIds).toEqual(['BIG'])
  })

  it('names the course that blocked the deepest branch, not one that was placed', () => {
    // 5-cycle on 1 day × 4 slots with 2 rooms passes all pre-checks (clique = 2, max per
    // student = 2, 5 <= 8 room-slots) yet has no solution: MRV reorders courses across branches,
    // and the reported blocked course must be the unplaced course at the deepest branch.
    const enrolment: [string, string[]][] = [
      ['A', ['s1', 's5']],
      ['B', ['s1', 's2']],
      ['C', ['s2', 's3']],
      ['D', ['s3', 's4']],
      ['E', ['s4', 's5']],
    ]
    const { relaxation } = DEFAULT_SCHEDULER_CONFIG
    class DeepestProbe extends ExamSchedulerEngine {
      get placedAtDeepest(): string[] {
        return this.bestAssignments.map((exam) => exam.courseId)
      }
    }
    const engine = new DeepestProbe({
      students: [],
      courses: enrolment.map(([id, students]) => new Course(id, id, students)),
      classrooms: [new Classroom('R1', 5), new Classroom('R2', 5)],
      daysCount: 1,
      slotsPerDay: 4,
      config: {
        ...DEFAULT_SCHEDULER_CONFIG,
        relaxation: { ...relaxation, maxDaysCount: 1, maxSlotsPerDay: 4 },
      },
    })
    const result = engine.generateSchedule()

    expect(result.success).toBe(false)
    expect(result.conflictReport?.blockedCourseIds).toHaveLength(1)
    expect(engine.placedAtDeepest).toHaveLength(4)
    expect(engine.placedAtDeepest).not.toContain(result.conflictReport!.blockedCourseIds[0])
  })

  it('never relaxes Rule 1 (SR-02) or Rule 2 (SR-01)', () => {
    const before = structuredClone(DEFAULT_SCHEDULER_CONFIG)
    const engine = new RelaxationProbe({
      students: [],
      courses: [],
      classrooms: [],
      daysCount: 5,
      slotsPerDay: 4,
    })
    for (let i = 0; i < 10; i++) engine.relax()

    expect(engine.period).toEqual({ daysCount: 10, slotsPerDay: 6 })
    // only the period grows: each step carries the period size and nothing else
    for (const step of engine.steps) {
      expect(Object.keys(step).sort()).toEqual(['daysCount', 'kind', 'slotsPerDay'])
    }
    expect(DEFAULT_SCHEDULER_CONFIG).toEqual(before)
    expect(DEFAULT_SCHEDULER_CONFIG.maxExamsPerStudentPerDay).toBe(2)
    expect(DEFAULT_SCHEDULER_CONFIG.minSlotGapPerStudent).toBe(2)
  })
})

describe('scoring [D4-4]', () => {
  const config = DEFAULT_SCHEDULER_CONFIG

  it('scores a balanced schedule better than an unbalanced one', () => {
    // same 4 exams and 2 rooms; only the spread over 2 days differs (SR-06)
    const balanced = new Schedule(2, 4, [
      exam('A', 'R1', 0, 0),
      exam('B', 'R2', 0, 2),
      exam('C', 'R1', 1, 0),
      exam('D', 'R2', 1, 2),
    ])
    const unbalanced = new Schedule(2, 4, [
      exam('A', 'R1', 0, 0),
      exam('B', 'R2', 0, 0),
      exam('C', 'R1', 0, 2),
      exam('D', 'R2', 0, 2),
    ])

    expect(scoreSchedule(balanced, config)).toBeLessThan(scoreSchedule(unbalanced, config))
  })

  it('scores a schedule with a balanced room load better (SR-07, D-10)', () => {
    const oneRoom = new Schedule(2, 4, [exam('A', 'R1', 0, 0), exam('B', 'R1', 1, 0)])
    const balanced = new Schedule(2, 4, [exam('A', 'R1', 0, 0), exam('B', 'R2', 1, 0)])

    // same day balance; the busiest room holds 2 exams against 1
    expect(scoreSchedule(oneRoom, config) - scoreSchedule(balanced, config)).toBe(
      config.scoringWeights.classroomUsage,
    )
  })

  it('counts a course split across rooms as one exam of its day', () => {
    const split = new Schedule(2, 4, [exam('A', 'R1', 0, 0), exam('A', 'R2', 0, 0)])
    const single = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])

    // exams per day [1, 0] in both, and each room holds one part: the split costs nothing extra
    expect(scoreSchedule(split, config)).toBe(scoreSchedule(single, config))
    expect(scoreSchedule(split, config)).toBe(0.25 + 1)
  })

  it('prefers a candidate on the lighter day', () => {
    const schedule = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])
    const room = new Classroom('R1', 40)

    const sameDay = scoreCandidate(
      { timeSlot: new TimeSlot(0, 2, ''), classrooms: [room] },
      schedule,
      config,
    )
    const otherDay = scoreCandidate(
      { timeSlot: new TimeSlot(1, 0, ''), classrooms: [room] },
      schedule,
      config,
    )

    expect(otherDay).toBeLessThan(sameDay)
  })

  it('prefers the room with fewer exams on that day, then in the whole period (D-10)', () => {
    const r1 = new Classroom('R1', 40)
    const r2 = new Classroom('R2', 40)
    const at = (day: number, slot: number, room: Classroom) => ({
      timeSlot: new TimeSlot(day, slot, ''),
      classrooms: [room],
    })

    // R1 already holds an exam on day 1
    const sameDay = new Schedule(2, 4, [exam('A', 'R1', 1, 0)])
    expect(scoreCandidate(at(1, 2, r2), sameDay, config)).toBeLessThan(
      scoreCandidate(at(1, 2, r1), sameDay, config),
    )
    // R1 holds an exam on day 0 only: on day 1 the period use decides
    const otherDay = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])
    expect(scoreCandidate(at(1, 0, r2), otherDay, config)).toBeLessThan(
      scoreCandidate(at(1, 0, r1), otherDay, config),
    )
  })

  it('applies the configured weights', () => {
    const schedule = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])
    const candidate = { timeSlot: new TimeSlot(0, 2, ''), classrooms: [new Classroom('R1', 40)] }
    const roomsOnly = { ...config, scoringWeights: { dayBalance: 0, classroomUsage: 3 } }
    const daysOnly = { ...config, scoringWeights: { dayBalance: 2, classroomUsage: 0 } }

    // R1: 1 exam on that day (3 × 1) plus 1 in the period, scaled below one (3 × 1 / 2)
    expect(scoreCandidate(candidate, schedule, roomsOnly)).toBe(4.5)
    // day 0 already holds 1 exam
    expect(scoreCandidate(candidate, schedule, daysOnly)).toBe(2)
  })

  describe('room preference (D-04, D-10)', () => {
    /** Runs the engine on courses with disjoint students and returns course → rooms. */
    function roomsOf(courses: [string, number][], classrooms: Classroom[]) {
      const result = new ExamSchedulerEngine({
        students: [],
        courses: courses.map(
          ([id, size]) =>
            new Course(
              id,
              id,
              Array.from({ length: size }, (_, i) => `${id}${i}`),
            ),
        ),
        classrooms,
        daysCount: 5,
        slotsPerDay: 4,
      }).generateSchedule()
      expect(result.success).toBe(true)
      expect(audit(result.schedule!, classrooms)).toEqual([])
      const rooms: Record<string, string[]> = {}
      for (const exam of result.schedule!.assignments) {
        ;(rooms[exam.courseId] ??= []).push(exam.classroomId)
      }
      return rooms
    }

    it('puts a 30-student course in the free 40-seat room, not the 60-seat room', () => {
      const rooms = [new Classroom('R60', 60), new Classroom('R40', 40)]
      expect(roomsOf([['C', 30]], rooms)).toEqual({ C: ['R40'] })
    })

    it('prefers the smallest fitting room over a larger room already in use', () => {
      // BIG only fits R60; SMALL then takes the free R40, not the used R60
      const rooms = [new Classroom('R60', 60), new Classroom('R40', 40)]
      expect(
        roomsOf(
          [
            ['BIG', 50],
            ['SMALL', 30],
          ],
          rooms,
        ),
      ).toEqual({ BIG: ['R60'], SMALL: ['R40'] })
    })

    it('balances equally small rooms: least used on the day, then in the period, then by ID (D-10)', () => {
      const r1 = new Classroom('R1', 40)
      const r2 = new Classroom('R2', 40)
      const r10 = new Classroom('R10', 40)
      const order = (schedule: Schedule, day: number, slot: number, rooms: Classroom[]) =>
        rankCandidates(
          rooms.map((room) => ({ timeSlot: new TimeSlot(day, slot, ''), classrooms: [room] })),
          schedule,
          config,
        ).map((candidate) => candidate.classrooms[0].classroomId)

      // R2 holds an exam on day 1, so R1 comes first on that day
      expect(order(new Schedule(2, 4, [exam('A', 'R2', 1, 0)]), 1, 2, [r2, r1])).toEqual([
        'R1',
        'R2',
      ])
      // R2 holds an exam on day 0 only: on day 1 the less used R1 comes first
      expect(order(new Schedule(2, 4, [exam('A', 'R2', 0, 0)]), 1, 0, [r2, r1])).toEqual([
        'R1',
        'R2',
      ])
      // full tie: by classroom ID, in numeric order
      expect(order(new Schedule(2, 4, []), 0, 0, [r10, r2, r1])).toEqual(['R1', 'R2', 'R10'])
      // in a run, the second course takes the unused room
      expect(
        roomsOf(
          [
            ['A', 30],
            ['B', 30],
          ],
          [r1, r2],
        ),
      ).toEqual({ A: ['R1'], B: ['R2'] })
    })

    it('a course that needs two rooms uses exactly two, in one slot (D-04)', () => {
      const rooms = ['R1', 'R2', 'R3', 'R4'].map((id) => new Classroom(id, 40))
      const result = new ExamSchedulerEngine({
        students: [],
        courses: [
          new Course(
            'BIG',
            'BIG',
            Array.from({ length: 70 }, (_, i) => `s${i}`),
          ),
        ],
        classrooms: rooms,
        daysCount: 5,
        slotsPerDay: 4,
      }).generateSchedule()

      expect(result.success).toBe(true)
      const parts = result.schedule!.assignments
      expect(parts).toHaveLength(2)
      expect(
        new Set(parts.map(({ timeSlot }) => `${timeSlot.dayIndex}:${timeSlot.slotIndex}`)).size,
      ).toBe(1)
      expect(parts.map((part) => part.studentIds.length).reduce((a, b) => a + b)).toBe(70)
      expect(audit(result.schedule!, rooms)).toEqual([])
    })

    it('balances the rooms within a day (D-10)', () => {
      // four courses without shared students, one day of four slots, two equal rooms
      const rooms = [new Classroom('R1', 40), new Classroom('R2', 40)]
      const result = new ExamSchedulerEngine({
        students: [],
        courses: ['A', 'B', 'C', 'D'].map(
          (id) =>
            new Course(
              id,
              id,
              Array.from({ length: 30 }, (_, i) => `${id}${i}`),
            ),
        ),
        classrooms: rooms,
        daysCount: 1,
        slotsPerDay: 4,
      }).generateSchedule()

      expect(result.success).toBe(true)
      expect(audit(result.schedule!, rooms)).toEqual([])
      const perRoom = new Map<string, number>()
      for (const part of result.schedule!.assignments) {
        perRoom.set(part.classroomId, (perRoom.get(part.classroomId) ?? 0) + 1)
      }
      expect(Object.fromEntries(perRoom)).toEqual({ R1: 2, R2: 2 })
    })

    it('splits a course only when no single room fits, over the fewest rooms', () => {
      const rooms = [new Classroom('R40a', 40), new Classroom('R40b', 40), new Classroom('R60', 60)]
      expect(roomsOf([['FITS', 50]], rooms)).toEqual({ FITS: ['R60'] })
      expect(roomsOf([['SPLIT', 70]], rooms)).toEqual({ SPLIT: ['R60', 'R40a'] })
    })
  })

  it('counts the load of every room of a split candidate (D-04)', () => {
    const schedule = new Schedule(2, 4, [exam('A', 'R1', 1, 0)])
    const slot = new TimeSlot(1, 2, '')
    const roomsOnly = { ...config, scoringWeights: { dayBalance: 0, classroomUsage: 1 } }
    const r1 = new Classroom('R1', 40)
    const r2 = new Classroom('R2', 40)
    const r3 = new Classroom('R3', 40)

    expect(scoreCandidate({ timeSlot: slot, classrooms: [r2, r3] }, schedule, roomsOnly)).toBe(0)
    // R1: 1 exam on day 1 plus 1 in the period, scaled below one
    expect(scoreCandidate({ timeSlot: slot, classrooms: [r1, r2] }, schedule, roomsOnly)).toBe(1.5)
  })

  it('applies the day-balance weight to the exams of the day and to the day variance', () => {
    const schedule = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])
    const room = new Classroom('R1', 40)
    const balanceOnly = { ...config, scoringWeights: { dayBalance: 2, classroomUsage: 0 } }

    // candidate: 1 exam already on day 0, none on day 1
    expect(
      scoreCandidate(
        { timeSlot: new TimeSlot(0, 2, ''), classrooms: [room] },
        schedule,
        balanceOnly,
      ),
    ).toBe(2)
    expect(
      scoreCandidate(
        { timeSlot: new TimeSlot(1, 0, ''), classrooms: [room] },
        schedule,
        balanceOnly,
      ),
    ).toBe(0)
    // schedule: variance of [1, 0] is 0.25; the busiest room holds 1 exam
    expect(scoreSchedule(schedule, balanceOnly)).toBe(0.5)
    expect(scoreSchedule(schedule, config)).toBe(1.25)
  })

  describe('distribution on the sample data (D-10)', () => {
    const first = runOnSample().result
    const second = runOnSample().result
    const assignments = first.schedule?.assignments ?? []

    it('schedules the sample with zero violations', () => {
      expect(first.success).toBe(true)
      const { classrooms } = readSampleData()
      expect(audit(first.schedule!, classrooms)).toEqual([])
    })

    it('spreads the 20 exams over the classrooms, at most ⌈20 / 10⌉ = 2 per room', () => {
      const perRoom = new Map<string, number>()
      for (const part of assignments) {
        perRoom.set(part.classroomId, (perRoom.get(part.classroomId) ?? 0) + 1)
      }
      expect(perRoom.size).toBe(SAMPLE_COUNTS.classrooms)
      expect(Math.max(...perRoom.values())).toBe(
        Math.ceil(SAMPLE_COUNTS.courses / SAMPLE_COUNTS.classrooms),
      )
    })

    it('spreads the exams over the days: the counts differ by at most 1', () => {
      const { daysCount } = first.schedule!
      const perDay = Array.from({ length: daysCount }, () => 0)
      for (const part of assignments) perDay[part.timeSlot.dayIndex] += 1
      // 7 × 6: 20 exams in 7 days, at most 3 a day because all courses conflict (SR-02)
      expect(perDay.slice().sort()).toEqual([2, 3, 3, 3, 3, 3, 3])
      expect(Math.max(...perDay) - Math.min(...perDay)).toBeLessThanOrEqual(1)
    })

    it('gives the same schedule on every run', () => {
      expect(second.schedule?.toDto()).toEqual(first.schedule?.toDto())
    })
  })

  it('an optimized run scores better than an unoptimized baseline on the sample data', () => {
    // baseline: all weights 0, so candidates are tried in plain (day, slot, room) order and the
    // first days fill up. A 10 × 6 period leaves room to spread the 20 exams (SR-06).
    const baselineConfig = { ...config, scoringWeights: { dayBalance: 0, classroomUsage: 0 } }
    const period = { daysCount: 10, slotsPerDay: 6 }
    const optimized = runOnSample(period).result
    const baseline = runOnSample({ ...period, config: baselineConfig }).result

    expect(optimized.success && baseline.success).toBe(true)
    expect(scoreSchedule(optimized.schedule!, config)).toBeLessThan(
      scoreSchedule(baseline.schedule!, config),
    )
  })

  it('breaks symmetry across equal-capacity rooms in the same slot when backtracking', () => {
    // Three courses sharing a student cannot all fit in 1 day × 4 slots (SR-01 allows at most 2
    // exams per student per day). With 6 equal-capacity rooms, trying every room in each failed
    // slot would multiply backtracks by 6× per depth; symmetry breaking tries only one per slot.
    const rooms = Array.from({ length: 6 }, (_, i) => new Classroom(`R${i + 1}`, 40))
    const courses = ['C1', 'C2', 'C3'].map((id) => new Course(id, id, ['S1']))
    const students = [new Student('S1', ['C1', 'C2', 'C3'])]
    const noRelaxConfig = {
      ...config,
      relaxation: {
        maxSlotsPerDay: 4,
        maxDaysCount: 1,
        order: [] as ('addSlotPerDay' | 'addDay')[],
      },
    }
    const result = new ExamSchedulerEngine({
      students,
      courses,
      classrooms: rooms,
      daysCount: 1,
      slotsPerDay: 4,
      config: noRelaxConfig,
    }).generateSchedule()

    expect(result.success).toBe(false)
    // With 4 slots on 1 day and 1 room tried per slot, C1 has 4 choices × C2 has 2 choices = 8
    // leaves (at most 12 backtracks total), instead of 24 × 12 = 288 without symmetry breaking.
    expect(result.stats.backtrackCount).toBeLessThanOrEqual(16)
  })
})

describe('pre-check feasibility bounds and zero-student courses (v1.1.1)', () => {
  it('skips periods that violate SR-01 (max 2 exams/day per student) without searching', () => {
    // 11 courses all taken by one student: 5 days × 4/5/6 slots can hold at most 10 exams
    // under SR-01 (2/day × 5 days). Must skip 5×4, 5×5, 5×6 immediately and solve in 6×6.
    const courses = Array.from(
      { length: 11 },
      (_, i) => new Course(`C${i + 1}`, `C${i + 1}`, ['S1']),
    )
    const classrooms = [new Classroom('R1', 40)]
    const result = new ExamSchedulerEngine({
      students: [
        new Student(
          'S1',
          courses.map((c) => c.courseId),
        ),
      ],
      courses,
      classrooms,
      daysCount: 5,
      slotsPerDay: 4,
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 6, slotsPerDay: 6 })
    expect(result.stats.backtrackCount).toBe(0)
    expect(audit(result.schedule!, classrooms)).toEqual([])
  })

  it('reports SR-01 immediately when a single student exceeds maxDaysCount × 2 exams', () => {
    // 21 courses for one student cannot fit even in 10 days × 6 slots (max 20 exams under SR-01).
    const courses = Array.from(
      { length: 21 },
      (_, i) => new Course(`C${i + 1}`, `C${i + 1}`, ['S1']),
    )
    const result = new ExamSchedulerEngine({
      students: [
        new Student(
          'S1',
          courses.map((c) => c.courseId),
        ),
      ],
      courses,
      classrooms: [new Classroom('R1', 40)],
      daysCount: 5,
      slotsPerDay: 4,
    }).generateSchedule()

    expect(result.success).toBe(false)
    expect(result.stats.backtrackCount).toBe(0)
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 10, slotsPerDay: 6 })
    expect(result.conflictReport?.affectedStudentIds).toContain('S1')
    expect(result.conflictReport?.reasons.every((r) => r.rule === 'SR-01')).toBe(true)
  })

  it('does not falsely cap a pairwise conflict clique by SR-01 when no single student takes all courses', () => {
    // A-B share s1, B-C share s2, A-C share s3: pairwise clique of 3, but each student has only
    // 2 courses, so 1 day × 6 slots (slots 0, 2, 4) is valid and must succeed without relaxing.
    const courses = [
      new Course('A', 'A', ['s1', 's3']),
      new Course('B', 'B', ['s1', 's2']),
      new Course('C', 'C', ['s2', 's3']),
    ]
    const classrooms = [new Classroom('R1', 10)]
    const result = new ExamSchedulerEngine({
      students: [],
      courses,
      classrooms,
      daysCount: 1,
      slotsPerDay: 6,
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.relaxationsApplied).toEqual([])
    expect(audit(result.schedule!, classrooms)).toEqual([])
  })

  it('skips periods with insufficient classroom × slot capacity without searching', () => {
    // 25 disjoint courses with 1 classroom: 5×4 = 20 room-slots is impossible; relaxes to 5×5.
    const courses = Array.from(
      { length: 25 },
      (_, i) => new Course(`C${i + 1}`, `C${i + 1}`, [`S${i + 1}`]),
    )
    const classrooms = [new Classroom('R1', 40)]
    const result = new ExamSchedulerEngine({
      students: [],
      courses,
      classrooms,
      daysCount: 5,
      slotsPerDay: 4,
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 5, slotsPerDay: 5 })
    expect(result.stats.backtrackCount).toBe(0)
    expect(audit(result.schedule!, classrooms)).toEqual([])
  })

  it('skips periods when large single-room courses exceed large-classroom slot capacity', () => {
    // 10 courses of 50 students must each use the single 60-seat room; 2×4 = 8 slots is too small.
    const courses = Array.from(
      { length: 10 },
      (_, i) =>
        new Course(
          `BIG${i + 1}`,
          `BIG${i + 1}`,
          Array.from({ length: 50 }, (_, j) => `S_${i}_${j}`),
        ),
    )
    const classrooms = [
      new Classroom('R_BIG', 60),
      new Classroom('R_S1', 20),
      new Classroom('R_S2', 20),
    ]
    const result = new ExamSchedulerEngine({
      students: [],
      courses,
      classrooms,
      daysCount: 2,
      slotsPerDay: 4,
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 2, slotsPerDay: 5 })
    expect(result.stats.backtrackCount).toBe(0)
    expect(audit(result.schedule!, classrooms)).toEqual([])
  })

  it('reports SR-03/SR-05 immediately when classroom × slot capacity fails even at 10×6', () => {
    const courses = Array.from(
      { length: 65 },
      (_, i) => new Course(`C${i + 1}`, `C${i + 1}`, [`S${i + 1}`]),
    )
    const result = new ExamSchedulerEngine({
      students: [],
      courses,
      classrooms: [new Classroom('R1', 40)],
      daysCount: 5,
      slotsPerDay: 4,
    }).generateSchedule()

    expect(result.success).toBe(false)
    expect(result.stats.backtrackCount).toBe(0)
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 10, slotsPerDay: 6 })
    expect(result.conflictReport?.reasons.every((r) => r.rule === 'SR-03/SR-05')).toBe(true)
  })

  it('omits zero-student courses from the schedule and does not let them occupy classrooms', () => {
    // 2 active courses + 3 zero-student courses in 1 classroom × 1 day × 2 slots:
    // fits in 1×2 ONLY because zero-student courses are not scheduled.
    const courses = [
      new Course('CourseCode_01', 'CourseCode_01', ['S1']),
      new Course('CourseCode_02', 'CourseCode_02', ['S2']),
      new Course('CourseCode_05_EmptyList', 'CourseCode_05_EmptyList', []),
      new Course('CourseCode_06_Omitted', 'CourseCode_06_Omitted', []),
      new Course('CourseCode_03', 'CourseCode_03', []),
    ]
    const classrooms = [new Classroom('R1', 40)]
    const result = new ExamSchedulerEngine({
      students: [new Student('S1', ['CourseCode_01']), new Student('S2', ['CourseCode_02'])],
      courses,
      classrooms,
      daysCount: 1,
      slotsPerDay: 2,
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.relaxationsApplied).toEqual([])
    expect(result.schedule!.assignments.map((a) => a.courseId).sort()).toEqual([
      'CourseCode_01',
      'CourseCode_02',
    ])
    expect(result.schedule!.assignments.every((a) => a.studentIds.length > 0)).toBe(true)
    expect(audit(result.schedule!, classrooms)).toEqual([])
  })

  it('succeeds with an empty schedule when every course has zero enrolled students', () => {
    const result = new ExamSchedulerEngine({
      students: [],
      courses: [new Course('Empty_1', 'Empty_1', []), new Course('Empty_2', 'Empty_2', [])],
      classrooms: [new Classroom('R1', 40)],
      daysCount: 5,
      slotsPerDay: 4,
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.schedule!.assignments).toEqual([])
  })
})
