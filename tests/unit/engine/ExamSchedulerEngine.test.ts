/**
 * Unit tests for the scheduling engine.
 * Owner: Alp Salın - D4-1, D4-2, D4-3, D4-4, D4-5
 * Replace each it.todo with a real test when the task is implemented.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULER_CONFIG, type SchedulerConfig } from '../../../src/core/config/defaults'
import { ConflictGraph } from '../../../src/core/engine/ConflictGraph'
import { ExamSchedulerEngine } from '../../../src/core/engine/ExamSchedulerEngine'
import { nextRelaxationStep, type RelaxationStep } from '../../../src/core/engine/relaxation'
import { scoreCandidate, scoreSchedule } from '../../../src/core/engine/scoring'
import { Classroom } from '../../../src/core/models/Classroom'
import { Course } from '../../../src/core/models/Course'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { TimeSlot } from '../../../src/core/models/TimeSlot'
import { SAMPLE_COUNTS, SAMPLE_FILES } from '../../helpers/sampleData'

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
})

describe('ExamSchedulerEngine.generateSchedule [D4-2]', () => {
  it.todo('produces a schedule with zero hard-constraint violations on the sample data')
  it.todo('never returns an invalid timetable as a success (SR-08)')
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

  // Needs the backtracking search (D4-2), which waits for the D3-2..D3-5 checks.
  it.todo('finds a solution for a period that is initially too small')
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

  it('scores a schedule using fewer rooms better (SR-07)', () => {
    const fewRooms = new Schedule(2, 4, [exam('A', 'R1', 0, 0), exam('B', 'R1', 1, 0)])
    const manyRooms = new Schedule(2, 4, [exam('A', 'R1', 0, 0), exam('B', 'R2', 1, 0)])

    expect(scoreSchedule(fewRooms, config)).toBeLessThan(scoreSchedule(manyRooms, config))
  })

  it('counts a course split across rooms as one exam of its day', () => {
    const split = new Schedule(2, 4, [exam('A', 'R1', 0, 0), exam('A', 'R2', 0, 0)])
    const single = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])

    // only the extra room differs, not the day balance
    expect(scoreSchedule(split, config) - scoreSchedule(single, config)).toBe(
      config.scoringWeights.classroomUsage,
    )
  })

  it('prefers a candidate on the lighter day', () => {
    const schedule = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])
    const room = new Classroom('R1', 40)

    const sameDay = scoreCandidate(
      { timeSlot: new TimeSlot(0, 2, ''), classroom: room },
      schedule,
      config,
    )
    const otherDay = scoreCandidate(
      { timeSlot: new TimeSlot(1, 0, ''), classroom: room },
      schedule,
      config,
    )

    expect(otherDay).toBeLessThan(sameDay)
  })

  it('prefers a candidate that reuses a room already in use', () => {
    const schedule = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])
    const slot = new TimeSlot(1, 0, '')

    const reused = scoreCandidate(
      { timeSlot: slot, classroom: new Classroom('R1', 40) },
      schedule,
      config,
    )
    const fresh = scoreCandidate(
      { timeSlot: slot, classroom: new Classroom('R2', 40) },
      schedule,
      config,
    )

    expect(reused).toBeLessThan(fresh)
  })

  it('applies the configured weights', () => {
    const schedule = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])
    const candidate = { timeSlot: new TimeSlot(1, 0, ''), classroom: new Classroom('R2', 40) }
    const roomsOnly = { ...config, scoringWeights: { dayBalance: 0, classroomUsage: 3 } }

    expect(scoreCandidate(candidate, schedule, roomsOnly)).toBe(3)
  })

  it('applies the day-balance weight to the variance of exams per day', () => {
    const schedule = new Schedule(2, 4, [exam('A', 'R1', 0, 0)])
    const sameDay = { timeSlot: new TimeSlot(0, 2, ''), classroom: new Classroom('R1', 40) }
    const balanceOnly = { ...config, scoringWeights: { dayBalance: 2, classroomUsage: 0 } }

    // exams per day [1, 0] -> [2, 0]: variance 0.25 -> 1, so the cost is 2 × 0.75
    expect(scoreCandidate(sameDay, schedule, balanceOnly)).toBe(1.5)
    // schedule: variance of [1, 0] is 0.25, one room used
    expect(scoreSchedule(schedule, balanceOnly)).toBe(0.5)
    expect(scoreSchedule(schedule, config)).toBe(1.25)
  })

  // Needs a full engine run (D4-2) to compare against an unoptimized baseline.
  it.todo('an optimized run scores better than an unoptimized baseline on the sample data')
})

describe('performance [D4-5]', () => {
  it.todo('solves the sample data in under 5 seconds')
})
