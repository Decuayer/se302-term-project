/**
 * Unit tests for the scheduling engine.
 * Owner: Alp Salın - D4-1, D4-2, D4-3, D4-4, D4-5
 * Replace each it.todo with a real test when the task is implemented.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULER_CONFIG } from '../../../src/core/config/defaults'
import { scoreCandidate, scoreSchedule } from '../../../src/core/engine/scoring'
import { Classroom } from '../../../src/core/models/Classroom'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { TimeSlot } from '../../../src/core/models/TimeSlot'

function exam(courseId: string, classroomId: string, day: number, slot: number): ExamAssignment {
  return new ExamAssignment(courseId, classroomId, new TimeSlot(day, slot, ''), [])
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
  it.todo('adds slots per day before adding days')
  it.todo('finds a solution for a period that is initially too small')
  it.todo('returns null at the configured limits')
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

  // Needs a full engine run (D4-2) to compare against an unoptimized baseline.
  it.todo('an optimized run scores better than an unoptimized baseline on the sample data')
})

describe('performance [D4-5]', () => {
  it.todo('solves the sample data in under 5 seconds')
})
