/**
 * Unit tests for the hard constraints (at least 15 scenarios required by D3-5).
 * Owner: Çağrı Taşöz - D3-1, D3-2, D3-3, D3-4, D3-5, D3-6
 * Replace each it.todo with a real test when the task is implemented.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULER_CONFIG } from '../../../src/core/config/defaults'
import { ScheduleConstraintValidator } from '../../../src/core/constraints/ScheduleConstraintValidator'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { Student } from '../../../src/core/models/Student'
import { TimeSlot } from '../../../src/core/models/TimeSlot'

const { daysCount, slotsPerDay, slotLabels } = DEFAULT_SCHEDULER_CONFIG
const LAST_SLOT = slotsPerDay - 1

function slot(dayIndex: number, slotIndex: number): TimeSlot {
  return new TimeSlot(dayIndex, slotIndex, slotLabels[slotIndex] ?? `Slot ${slotIndex + 1}`)
}

function exam(courseId: string, at: TimeSlot, studentIds: string[]): ExamAssignment {
  return new ExamAssignment(courseId, 'Classroom_01', at, studentIds)
}

function scheduleWith(...assignments: ExamAssignment[]): Schedule {
  return new Schedule(daysCount, slotsPerDay, assignments)
}

describe('Rule 1 - no consecutive slots (SR-02) [D3-1]', () => {
  const validator = new ScheduleConstraintValidator()
  const student = new Student('Std_ID_001')

  it('rejects an exam in the slot right after another exam of the same student', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(0, 1), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 2), schedule)).toBe(false)
  })

  it('rejects an exam in the slot right before another exam of the same student', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(0, 2), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 1), schedule)).toBe(false)
  })

  it('accepts an exam with one empty slot in between', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(0, 0), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 2), schedule)).toBe(true)
  })

  it('does not treat the last slot of a day and the first slot of the next day as consecutive', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(0, LAST_SLOT), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(student, slot(1, 0), schedule)).toBe(true)
  })

  it('accepts any slot when the schedule is empty', () => {
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 0), scheduleWith())).toBe(true)
  })

  it('ignores adjacent exams that belong to other students', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(0, 1), ['Std_ID_002', 'Std_ID_003']))
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 2), schedule)).toBe(true)
  })

  it('rejects the slot when any one of several exams that day is adjacent', () => {
    const schedule = scheduleWith(
      exam('CourseCode_01', slot(0, 0), ['Std_ID_001']),
      exam('CourseCode_02', slot(0, 3), ['Std_ID_001']),
    )
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 2), schedule)).toBe(false)
  })

  it('uses config.minSlotGapPerStudent as the minimum distance', () => {
    const strict = new ScheduleConstraintValidator({
      ...DEFAULT_SCHEDULER_CONFIG,
      minSlotGapPerStudent: 3,
    })
    const schedule = scheduleWith(exam('CourseCode_01', slot(0, 0), ['Std_ID_001']))
    expect(strict.checkNoConsecutiveSlots(student, slot(0, 2), schedule)).toBe(false)
    expect(strict.checkNoConsecutiveSlots(student, slot(0, 3), schedule)).toBe(true)
  })
})

describe('SR-04 - no two exams in the same slot [D3-1]', () => {
  it('rejects two exams of one student in the same slot', () => {
    const validator = new ScheduleConstraintValidator()
    const schedule = scheduleWith(exam('CourseCode_01', slot(0, 1), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(new Student('Std_ID_001'), slot(0, 1), schedule)).toBe(
      false,
    )
  })
})

describe('Rule 2 - at most two exams per day (SR-01) [D3-2]', () => {
  it.todo('accepts a second exam on the same day')
  it.todo('rejects a third exam on the same day')
  it.todo('keeps counters correct after an assignment is undone')
})

describe('Rule 3 - classroom capacity and overlap (SR-03, SR-05) [D3-3]', () => {
  it.todo('accepts a course whose student count equals the room capacity')
  it.todo('rejects a course larger than the room capacity')
  it.todo('rejects a second exam in the same room and slot')
})

describe('generateCandidateSlots [D3-4]', () => {
  it.todo('returns only candidates that satisfy every hard rule')
  it.todo('returns an empty list when no placement is possible')
})

describe('validateFullSchedule [D3-5]', () => {
  it.todo('reports zero violations for a valid schedule')
  it.todo('reports every violation in an invalid schedule')
})

describe('buildConflictReport [D3-6]', () => {
  it.todo('lists blocked courses, affected students and the violated rule')
})
