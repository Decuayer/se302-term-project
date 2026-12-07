/**
 * Unit tests for the scheduling engine.
 * Owner: Alp Salın - D4-1, D4-2, D4-3, D4-4, D4-5
 * Replace each it.todo with a real test when the task is implemented.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULER_CONFIG, type SchedulerConfig } from '../../../src/core/config/defaults'
import { ExamSchedulerEngine } from '../../../src/core/engine/ExamSchedulerEngine'
import { nextRelaxationStep, type RelaxationStep } from '../../../src/core/engine/relaxation'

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

describe('ConflictGraph [D4-1]', () => {
  it.todo('builds a 20-node graph from the sample attendance data')
  it.todo('orders courses deterministically by degree, size and code')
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

  // Needs the backtracking search (D4-2), which waits for the D3-2..D3-5 checks.
  it.todo('finds a solution for a period that is initially too small')
})

describe('scoring [D4-4]', () => {
  it.todo('scores a balanced schedule better than an unbalanced one')
})

describe('performance [D4-5]', () => {
  it.todo('solves the sample data in under 5 seconds')
})
