import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExamSchedulerEngineOptions } from '../../../src/core/engine/ExamSchedulerEngine'
import type { ScheduleResult } from '../../../src/core/models/ScheduleResult'
import { NotImplementedError } from '../../../src/shared/errors'
import type { WorkerResponse, WorkerRunPayload } from '../../../src/shared/ipcTypes'

/** Lets each test replace generateSchedule; null means "use the real engine". */
const engine = vi.hoisted(() => ({
  generate: null as null | ((options: ExamSchedulerEngineOptions) => unknown),
  lastOptions: null as null | ExamSchedulerEngineOptions,
}))

vi.mock('../../../src/core/engine/ExamSchedulerEngine', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../src/core/engine/ExamSchedulerEngine')>()
  class ControllableEngine extends actual.ExamSchedulerEngine {
    private readonly options: ExamSchedulerEngineOptions
    constructor(options: ExamSchedulerEngineOptions) {
      super(options)
      this.options = options
      engine.lastOptions = options
    }
    override generateSchedule(): ScheduleResult {
      return engine.generate
        ? (engine.generate(this.options) as ScheduleResult)
        : super.generateSchedule()
    }
  }
  return { ...actual, ExamSchedulerEngine: ControllableEngine }
})

const { buildModels, handleRunRequest } = await import('../../../src/main/workers/schedulerWorker')

const payload: WorkerRunPayload = {
  studentIds: ['Std_ID_001', 'Std_ID_002'],
  courses: [
    { courseId: 'CourseCode_01', enrolledStudentIds: ['Std_ID_001', 'Std_ID_002'] },
    { courseId: 'CourseCode_02', enrolledStudentIds: ['Std_ID_001'] },
  ],
  classrooms: [{ classroomId: 'Classroom_01', capacity: 40 }],
  daysCount: 5,
  slotsPerDay: 4,
}

const scheduleDto = {
  daysCount: 5,
  slotsPerDay: 4,
  assignments: [
    {
      courseId: 'CourseCode_01',
      classroomId: 'Classroom_01',
      timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '09:00' },
      studentIds: ['Std_ID_001', 'Std_ID_002'],
    },
  ],
}

function run(): WorkerResponse[] {
  const messages: WorkerResponse[] = []
  handleRunRequest(payload, (message) => messages.push(message))
  return messages
}

beforeEach(() => {
  engine.generate = null
  engine.lastOptions = null
})

describe('schedulerWorker.handleRunRequest', () => {
  it('runs the real engine and posts its validated schedule as the result', () => {
    const messages = run()

    // worker "preparing" and "searching", the engine's own "searching" events, then "completed"
    expect(messages.slice(0, 2).map((message) => message.type)).toEqual(['progress', 'progress'])
    expect(messages.at(-2)).toMatchObject({ type: 'progress', payload: { phase: 'completed' } })
    expect(messages.at(-1)).toMatchObject({
      type: 'result',
      payload: { success: true, relaxationsApplied: [], conflictReport: null, errorMessage: null },
    })
    const result = messages.at(-1)!.payload as { schedule: typeof scheduleDto }
    expect(result.schedule.assignments.map((exam) => exam.courseId).sort()).toEqual([
      'CourseCode_01',
      'CourseCode_02',
    ])
  })

  it('reports an unimplemented engine dependency as ENGINE_ERROR without throwing', () => {
    // The real engine reaches no stub on this payload any more (D3-5), so the engine throws one.
    engine.generate = () => {
      throw new NotImplementedError('D3-6')
    }
    const messages = run()

    expect(messages.map((message) => message.type)).toEqual(['progress', 'progress', 'error'])
    expect(messages.at(-1)).toEqual({
      type: 'error',
      payload: {
        code: 'ENGINE_ERROR',
        message: 'The scheduling engine is not available yet (task D3-6).',
      },
    })
  })

  it('posts lifecycle progress, relays engine progress and posts a plain result', () => {
    engine.generate = (options) => {
      options.onProgress?.({ phase: 'searching', percent: 50, message: 'Half way' })
      return {
        success: true,
        schedule: { toDto: () => scheduleDto },
        relaxationsApplied: [{ kind: 'addSlotPerDay', daysCount: 5, slotsPerDay: 5 }],
        conflictReport: null,
        stats: {
          elapsedMs: 3,
          backtrackCount: 1,
          usedClassroomCount: 1,
          usedDayCount: 1,
          score: 2,
        },
      }
    }

    const messages = run()

    expect(messages.map((message) => message.type)).toEqual([
      'progress',
      'progress',
      'progress',
      'progress',
      'result',
    ])
    expect(messages[2]).toEqual({
      type: 'progress',
      payload: { phase: 'searching', percent: 50, message: 'Half way' },
    })
    expect(messages[3]).toMatchObject({ type: 'progress', payload: { phase: 'completed' } })
    const result = messages.at(-1)
    expect(result).toEqual({
      type: 'result',
      payload: {
        success: true,
        schedule: scheduleDto,
        relaxationsApplied: [{ kind: 'addSlotPerDay', daysCount: 5, slotsPerDay: 5 }],
        conflictReport: null,
        stats: {
          elapsedMs: 3,
          backtrackCount: 1,
          usedClassroomCount: 1,
          usedDayCount: 1,
          score: 2,
        },
        errorMessage: null,
      },
    })
    // Only plain data crosses the thread boundary.
    expect(structuredClone(result)).toEqual(result)
  })

  it('reports "no valid schedule" as a result with success false', () => {
    engine.generate = () => ({
      success: false,
      schedule: null,
      relaxationsApplied: [],
      conflictReport: null,
      stats: {
        elapsedMs: 3,
        backtrackCount: 9,
        usedClassroomCount: 0,
        usedDayCount: 0,
        score: null,
      },
    })

    expect(run().at(-1)).toMatchObject({
      type: 'result',
      payload: {
        success: false,
        schedule: null,
        errorMessage: 'No valid schedule could be generated.',
      },
    })
  })

  it('maps any other engine exception to ENGINE_ERROR with its message', () => {
    engine.generate = () => {
      throw new Error('ran out of candidate slots')
    }

    expect(run().at(-1)).toEqual({
      type: 'error',
      payload: {
        code: 'ENGINE_ERROR',
        message: 'The scheduling engine stopped with an error (ran out of candidate slots).',
      },
    })
  })

  it('passes the period, the cancellation check and the rebuilt models to the engine', () => {
    engine.generate = () => {
      throw new Error('stop')
    }
    run()

    expect(engine.lastOptions).toMatchObject({ daysCount: 5, slotsPerDay: 4 })
    expect(engine.lastOptions?.isCancelled?.()).toBe(false)
    expect(engine.lastOptions?.students.map((student) => student.studentId)).toEqual([
      'Std_ID_001',
      'Std_ID_002',
    ])
  })
})

describe('schedulerWorker.buildModels', () => {
  it('rebuilds students with their courses, courses with their students, and classrooms', () => {
    const { students, courses, classrooms } = buildModels(payload)

    expect(students.map((student) => [student.studentId, student.enrolledCourseIds])).toEqual([
      ['Std_ID_001', ['CourseCode_01', 'CourseCode_02']],
      ['Std_ID_002', ['CourseCode_01']],
    ])
    expect(courses[0]).toMatchObject({
      courseId: 'CourseCode_01',
      courseName: 'CourseCode_01',
      enrolledStudentIds: ['Std_ID_001', 'Std_ID_002'],
    })
    expect(courses[0].enrolledStudentIds).not.toBe(payload.courses[0].enrolledStudentIds)
    expect(classrooms[0]).toMatchObject({ classroomId: 'Classroom_01', capacity: 40 })
  })
})

describe('schedulerWorker module boundaries', () => {
  it('imports only src/core, src/shared and Node built-ins (no Electron)', () => {
    const source = readFileSync(
      path.resolve(import.meta.dirname, '../../../src/main/workers/schedulerWorker.ts'),
      'utf8',
    )
    const imports = [...source.matchAll(/^import .* from '([^']+)'/gm)].map((match) => match[1])

    expect(imports.length).toBeGreaterThan(0)
    for (const specifier of imports) {
      expect(specifier).toMatch(/^(node:|\.\.\/\.\.\/core\/|\.\.\/\.\.\/shared\/)/)
    }
  })
})
