/**
 * Unit tests for the hard constraints (at least 15 scenarios required by D3-5).
 * Owner: Çağrı Taşöz - D3-1, D3-2, D3-3, D3-4, D3-5, D3-6
 * Replace each it.todo with a real test when the task is implemented.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SCHEDULER_CONFIG,
  getSlotLabel,
  type SchedulerConfig,
} from '../../../src/core/config/defaults'
import {
  countCandidateSlots,
  generateCandidateSlots,
  type CandidateAssignment,
  type CandidateContext,
} from '../../../src/core/constraints/candidateSlots'
import { ScheduleConstraintValidator } from '../../../src/core/constraints/ScheduleConstraintValidator'
import { ExamSchedulerEngine } from '../../../src/core/engine/ExamSchedulerEngine'
import { Classroom } from '../../../src/core/models/Classroom'
import { Course } from '../../../src/core/models/Course'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { Student } from '../../../src/core/models/Student'
import { TimeSlot } from '../../../src/core/models/TimeSlot'
import { fakeValidateFullSchedule, readSampleData } from '../../helpers/fakeConstraints'

const { daysCount, slotsPerDay, relaxation } = DEFAULT_SCHEDULER_CONFIG
const LAST_SLOT = slotsPerDay - 1
const LAST_RELAXED_SLOT = relaxation.maxSlotsPerDay - 1

/** A slot labelled as the app labels it (D-02): default time ranges, then "Extra slot <n>". */
function slot(dayIndex: number, slotIndex: number): TimeSlot {
  return new TimeSlot(dayIndex, slotIndex, getSlotLabel(slotIndex))
}

function exam(courseId: string, at: TimeSlot, studentIds: string[]): ExamAssignment {
  return new ExamAssignment(courseId, 'Classroom_01', at, studentIds)
}

function scheduleWith(...assignments: ExamAssignment[]): Schedule {
  return new Schedule(daysCount, slotsPerDay, assignments)
}

/** A schedule after relaxation added slots per day, up to the D-03 limit (6). */
function relaxedScheduleWith(...assignments: ExamAssignment[]): Schedule {
  return new Schedule(daysCount, relaxation.maxSlotsPerDay, assignments)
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

  describe('T-0 decision D-02 (docs/md/decisions.md)', () => {
    it('keeps the default minimum gap at 2 slot indexes', () => {
      expect(DEFAULT_SCHEDULER_CONFIG.minSlotGapPerStudent).toBe(2)
    })

    it('compares slot indexes and ignores clock-time labels', () => {
      // Adjacent indexes are rejected even when the labels look far apart in time...
      const adjacent = scheduleWith(
        exam('CourseCode_01', new TimeSlot(0, 0, '09:00–11:00'), ['Std_ID_001']),
      )
      expect(
        validator.checkNoConsecutiveSlots(student, new TimeSlot(0, 1, '16:30–18:30'), adjacent),
      ).toBe(false)

      // ...and indexes two apart are accepted even when the labels are identical.
      const twoApart = scheduleWith(
        exam('CourseCode_01', new TimeSlot(0, 0, '09:00–11:00'), ['Std_ID_001']),
      )
      expect(
        validator.checkNoConsecutiveSlots(student, new TimeSlot(0, 2, '09:00–11:00'), twoApart),
      ).toBe(true)
    })

    it('rejects relaxation slots 4 and 5 as consecutive, like any other indexes', () => {
      const schedule = relaxedScheduleWith(exam('CourseCode_01', slot(0, 4), ['Std_ID_001']))
      expect(validator.checkNoConsecutiveSlots(student, slot(0, 5), schedule)).toBe(false)
      expect(validator.checkNoConsecutiveSlots(student, slot(0, 3), schedule)).toBe(false)
    })

    it('accepts relaxation slots that are at least 2 indexes apart', () => {
      const schedule = relaxedScheduleWith(exam('CourseCode_01', slot(0, 3), ['Std_ID_001']))
      expect(validator.checkNoConsecutiveSlots(student, slot(0, 5), schedule)).toBe(true)
    })

    it('does not treat the last relaxation slot and the next day first slot as consecutive', () => {
      const schedule = relaxedScheduleWith(
        exam('CourseCode_01', slot(0, LAST_RELAXED_SLOT), ['Std_ID_001']),
      )
      expect(validator.checkNoConsecutiveSlots(student, slot(1, 0), schedule)).toBe(true)
    })
  })
})

describe('Rule 1 - edge cases [D3-1]', () => {
  const validator = new ScheduleConstraintValidator()
  const student = new Student('Std_ID_001')

  it('rejects the first slot of a day when the student has an exam in the second slot', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(2, 1), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(student, slot(2, 0), schedule)).toBe(false)
  })

  it('rejects the last slot of a day when the student has an exam in the slot before it', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(2, LAST_SLOT - 1), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(student, slot(2, LAST_SLOT), schedule)).toBe(false)
  })

  it('accepts the first and the last slot of the same day', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(2, 0), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(student, slot(2, LAST_SLOT), schedule)).toBe(true)
  })

  it('does not treat the first slot of a day and the last slot of the previous day as consecutive', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(1, 0), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(student, slot(0, LAST_SLOT), schedule)).toBe(true)
  })

  it('accepts every slot for a student who has no exams in a busy schedule', () => {
    const schedule = scheduleWith(
      ...Array.from({ length: slotsPerDay }, (_, slotIndex) =>
        exam(`CourseCode_0${slotIndex + 1}`, slot(0, slotIndex), ['Std_ID_002']),
      ),
    )
    for (let slotIndex = 0; slotIndex < slotsPerDay; slotIndex++) {
      expect(validator.checkNoConsecutiveSlots(student, slot(0, slotIndex), schedule)).toBe(true)
    }
  })

  it('reports an exam that is already in the schedule as a same-slot clash when re-checked', () => {
    // Callers re-checking a placed exam (e.g. validateFullSchedule, D3-5) must leave it out of
    // the schedule first; otherwise it matches itself with a gap of 0.
    const placed = exam('CourseCode_01', slot(0, 1), ['Std_ID_001'])
    expect(validator.checkNoConsecutiveSlots(student, placed.timeSlot, scheduleWith(placed))).toBe(
      false,
    )
    expect(validator.checkNoConsecutiveSlots(student, placed.timeSlot, scheduleWith())).toBe(true)
  })

  it('follows assignments that are added and undone while backtracking', () => {
    const schedule = scheduleWith()
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 2), schedule)).toBe(true)

    schedule.assignments.push(exam('CourseCode_01', slot(0, 1), ['Std_ID_001']))
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 2), schedule)).toBe(false)

    schedule.assignments.pop()
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 2), schedule)).toBe(true)
  })

  it('checks the student of a split course part only against their own part (D-04)', () => {
    // A course split across rooms is one assignment per room in the same slot (decision D-04).
    const schedule = scheduleWith(
      new ExamAssignment('CourseCode_01', 'Classroom_01', slot(0, 1), ['Std_ID_002']),
      new ExamAssignment('CourseCode_01', 'Classroom_02', slot(0, 1), ['Std_ID_001']),
    )
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 2), schedule)).toBe(false)
    expect(validator.checkNoConsecutiveSlots(new Student('Std_ID_003'), slot(0, 2), schedule)).toBe(
      true,
    )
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
  const validator = new ScheduleConstraintValidator()
  const student = new Student('Std_ID_001')

  it('accepts a second exam on the same day', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(0, 0), ['Std_ID_001']))
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(true)
  })

  it('rejects a third exam on the same day', () => {
    const schedule = scheduleWith(
      exam('CourseCode_01', slot(0, 0), ['Std_ID_001']),
      exam('CourseCode_02', slot(0, 2), ['Std_ID_001']),
    )
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(false)
  })

  it('keeps counters correct after an assignment is undone', () => {
    const schedule = scheduleWith(exam('CourseCode_01', slot(0, 0), ['Std_ID_001']))
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(true)

    schedule.assignments.push(exam('CourseCode_02', slot(0, 2), ['Std_ID_001']))
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(false)

    schedule.assignments.pop()
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(true)
  })

  it('accepts any day when the schedule is empty', () => {
    expect(validator.checkMaxExamsPerDay(student, 0, scheduleWith())).toBe(true)
  })

  it('counts only the exams on the given day', () => {
    const schedule = scheduleWith(
      exam('CourseCode_01', slot(0, 0), ['Std_ID_001']),
      exam('CourseCode_02', slot(0, 2), ['Std_ID_001']),
    )
    expect(validator.checkMaxExamsPerDay(student, 1, schedule)).toBe(true)
  })

  it("ignores other students' exams on the same day", () => {
    const schedule = scheduleWith(
      exam('CourseCode_01', slot(0, 0), ['Std_ID_002']),
      exam('CourseCode_02', slot(0, 2), ['Std_ID_002', 'Std_ID_003']),
    )
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(true)
  })

  it('counts a course split across rooms as one exam (D-04)', () => {
    // A split course is one assignment per room in the same slot (decision D-04).
    const schedule = scheduleWith(
      new ExamAssignment('CourseCode_01', 'Classroom_01', slot(0, 0), ['Std_ID_001']),
      new ExamAssignment('CourseCode_01', 'Classroom_02', slot(0, 0), ['Std_ID_001']),
    )
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(true)
  })

  it('rejects a third exam that Rule 1 alone would allow after relaxation', () => {
    // With 6 slots per day, slots 0, 2 and 4 are never consecutive, so only SR-01 stops it.
    const schedule = relaxedScheduleWith(
      exam('CourseCode_01', slot(0, 0), ['Std_ID_001']),
      exam('CourseCode_02', slot(0, 2), ['Std_ID_001']),
    )
    expect(validator.checkNoConsecutiveSlots(student, slot(0, 4), schedule)).toBe(true)
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(false)
  })

  it('uses config.maxExamsPerStudentPerDay as the limit', () => {
    const lenient = new ScheduleConstraintValidator({
      ...DEFAULT_SCHEDULER_CONFIG,
      maxExamsPerStudentPerDay: 3,
    })
    const schedule = relaxedScheduleWith(
      exam('CourseCode_01', slot(0, 0), ['Std_ID_001']),
      exam('CourseCode_02', slot(0, 2), ['Std_ID_001']),
    )
    expect(lenient.checkMaxExamsPerDay(student, 0, schedule)).toBe(true)

    schedule.assignments.push(exam('CourseCode_03', slot(0, 4), ['Std_ID_001']))
    expect(lenient.checkMaxExamsPerDay(student, 0, schedule)).toBe(false)
  })

  it('rejects one more exam when the day already holds three', () => {
    const schedule = relaxedScheduleWith(
      exam('CourseCode_01', slot(0, 0), ['Std_ID_001']),
      exam('CourseCode_02', slot(0, 2), ['Std_ID_001']),
      exam('CourseCode_03', slot(0, 4), ['Std_ID_001']),
    )
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(false)
  })

  it('counts an exam that is already in the schedule when re-checked', () => {
    // As with Rule 1, callers re-checking a placed exam (e.g. validateFullSchedule, D3-5) must
    // leave it out of the schedule first; otherwise it counts towards its own limit.
    const first = exam('CourseCode_01', slot(0, 0), ['Std_ID_001'])
    const second = exam('CourseCode_02', slot(0, 2), ['Std_ID_001'])
    expect(validator.checkMaxExamsPerDay(student, 0, scheduleWith(first, second))).toBe(false)
    expect(validator.checkMaxExamsPerDay(student, 0, scheduleWith(first))).toBe(true)
  })

  it('counts only the part of a split course that the student sits in (D-04)', () => {
    // Under D-04 each part holds only the students seated in its room.
    const schedule = scheduleWith(
      exam('CourseCode_01', slot(0, 0), ['Std_ID_001']),
      new ExamAssignment('CourseCode_02', 'Classroom_01', slot(0, 2), ['Std_ID_001']),
      new ExamAssignment('CourseCode_02', 'Classroom_02', slot(0, 2), ['Std_ID_002']),
    )
    expect(validator.checkMaxExamsPerDay(student, 0, schedule)).toBe(false)
    expect(validator.checkMaxExamsPerDay(new Student('Std_ID_002'), 0, schedule)).toBe(true)
  })
})

describe('Rule 3 - classroom capacity and overlap (SR-03, SR-05) [D3-3]', () => {
  const validator = new ScheduleConstraintValidator()
  const room40 = new Classroom('Classroom_01', 40)
  const room30 = new Classroom('Classroom_02', 30)

  function examIn(classroomId: string, courseId: string, at: TimeSlot): ExamAssignment {
    return new ExamAssignment(courseId, classroomId, at, ['Std_ID_001'])
  }

  describe('capacity (SR-03)', () => {
    it('accepts a course whose student count equals the room capacity', () => {
      expect(validator.checkRoomCapacity(room40, 40)).toBe(true)
    })

    it('rejects a course larger than the room capacity', () => {
      expect(validator.checkRoomCapacity(room40, 41)).toBe(false)
    })

    it('accepts a split course that fits the combined capacity of its rooms (D-04)', () => {
      expect(validator.checkRoomCapacity([room40, room30], 60)).toBe(true)
      expect(validator.checkRoomCapacity([room40, room30], 70)).toBe(true)
    })

    it('rejects a split course larger than the combined capacity of its rooms', () => {
      expect(validator.checkRoomCapacity([room40, room30], 71)).toBe(false)
    })

    it('counts a room listed twice only once', () => {
      expect(validator.checkRoomCapacity([room40, room40], 41)).toBe(false)
    })

    it('accepts an exam with no students in any room, and rejects students with no rooms', () => {
      expect(validator.checkRoomCapacity(room30, 0)).toBe(true)
      expect(validator.checkRoomCapacity([], 0)).toBe(true)
      expect(validator.checkRoomCapacity([], 1)).toBe(false)
    })

    it('uses the capacity read from the input, not a fixed limit', () => {
      const hall = new Classroom('Hall_A', 250)
      expect(validator.checkRoomCapacity(hall, 250)).toBe(true)
      expect(validator.checkRoomCapacity(hall, 251)).toBe(false)
    })

    it('treats a one-room list like the single-room check', () => {
      expect(validator.checkRoomCapacity([room40], 40)).toBe(true)
      expect(validator.checkRoomCapacity([room40], 41)).toBe(false)
    })
  })

  describe('overlap (SR-05)', () => {
    it('rejects a second exam in the same room and slot', () => {
      const schedule = scheduleWith(examIn('Classroom_01', 'CourseCode_01', slot(0, 1)))
      expect(validator.checkRoomAvailable(room40, slot(0, 1), schedule)).toBe(false)
    })

    it('accepts the same room in another slot or on another day', () => {
      const schedule = scheduleWith(examIn('Classroom_01', 'CourseCode_01', slot(0, 1)))
      expect(validator.checkRoomAvailable(room40, slot(0, 2), schedule)).toBe(true)
      expect(validator.checkRoomAvailable(room40, slot(1, 1), schedule)).toBe(true)
    })

    it('accepts another room in the same slot', () => {
      const schedule = scheduleWith(examIn('Classroom_01', 'CourseCode_01', slot(0, 1)))
      expect(validator.checkRoomAvailable(room30, slot(0, 1), schedule)).toBe(true)
    })

    it('accepts any room when the schedule is empty', () => {
      expect(validator.checkRoomAvailable(room40, slot(0, 0), scheduleWith())).toBe(true)
    })

    it('follows assignments that are added and undone while backtracking', () => {
      const schedule = scheduleWith()
      schedule.assignments.push(examIn('Classroom_01', 'CourseCode_01', slot(0, 1)))
      expect(validator.checkRoomAvailable(room40, slot(0, 1), schedule)).toBe(false)

      schedule.assignments.pop()
      expect(validator.checkRoomAvailable(room40, slot(0, 1), schedule)).toBe(true)
    })

    it('blocks only the rooms used by the parts of a split course (D-04)', () => {
      const schedule = scheduleWith(
        examIn('Classroom_01', 'CourseCode_01', slot(0, 1)),
        examIn('Classroom_02', 'CourseCode_01', slot(0, 1)),
      )
      expect(validator.checkRoomAvailable(room40, slot(0, 1), schedule)).toBe(false)
      expect(validator.checkRoomAvailable(room30, slot(0, 1), schedule)).toBe(false)
      expect(
        validator.checkRoomAvailable(new Classroom('Classroom_03', 40), slot(0, 1), schedule),
      ).toBe(true)
    })
  })
})

describe('generateCandidateSlots [D3-4]', () => {
  const roomA = new Classroom('Room_A', 40)
  const roomB = new Classroom('Room_B', 40)

  function contextFor(
    schedule: Schedule,
    classrooms: Classroom[] = [roomA, roomB],
    config: SchedulerConfig = DEFAULT_SCHEDULER_CONFIG,
  ): CandidateContext {
    return {
      schedule,
      classrooms,
      studentsById: new Map(),
      validator: new ScheduleConstraintValidator(config),
      config,
    }
  }

  /** A course whose students are s1, s2, …, s<count>. */
  function courseOf(courseId: string, count: number): Course {
    return new Course(
      courseId,
      courseId,
      Array.from({ length: count }, (_, i) => `s${i + 1}`),
    )
  }

  /** Candidates as "day/slot/room"; also checks that countCandidateSlots agrees. */
  function placesFor(course: Course, context: CandidateContext): string[] {
    const candidates = generateCandidateSlots(course, context)
    expect(countCandidateSlots(course, context)).toBe(candidates.length)
    return candidates.map(placeOf)
  }

  function placeOf(candidate: CandidateAssignment): string {
    const { dayIndex, slotIndex } = candidate.timeSlot
    return `${dayIndex}/${slotIndex}/${candidate.classrooms.map((room) => room.classroomId).join('+')}`
  }

  /** Slot indexes offered on `day`, without duplicates. */
  function slotsOn(places: string[], day: number): number[] {
    const slots = places.filter((p) => p.startsWith(`${day}/`)).map((p) => Number(p.split('/')[1]))
    return [...new Set(slots)]
  }

  it('offers every (day, slot, room) in a stable order when the schedule is empty', () => {
    const expected: string[] = []
    for (let day = 0; day < daysCount; day++) {
      for (let slotIndex = 0; slotIndex < slotsPerDay; slotIndex++) {
        expected.push(`${day}/${slotIndex}/Room_A`, `${day}/${slotIndex}/Room_B`)
      }
    }
    expect(placesFor(courseOf('C1', 1), contextFor(scheduleWith()))).toEqual(expected)
  })

  it('leaves out the same slot and the slots next to an exam of a shared student (Rule 1)', () => {
    const schedule = scheduleWith(exam('C0', slot(0, 1), ['s1']))
    const places = placesFor(courseOf('C1', 1), contextFor(schedule))

    expect(slotsOn(places, 0)).toEqual([3])
    expect(slotsOn(places, 1)).toEqual([0, 1, 2, 3])
  })

  it('leaves out a whole day on which a student already has two exams (Rule 2)', () => {
    // With 6 slots, slot 4 is two slots from slot 2, so only Rule 2 blocks day 0.
    const schedule = relaxedScheduleWith(
      exam('C0', slot(0, 0), ['s1']),
      exam('C9', slot(0, 2), ['s1']),
    )
    const places = placesFor(courseOf('C1', 1), contextFor(schedule))

    expect(slotsOn(places, 0)).toEqual([])
    expect(slotsOn(places, 1)).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('leaves out rooms that are too small for the course (Rule 3, SR-03)', () => {
    const small = new Classroom('Room_S', 30)
    const context = contextFor(scheduleWith(), [roomA, small])

    expect(new Set(placesFor(courseOf('C1', 35), context).map((p) => p.split('/')[2]))).toEqual(
      new Set(['Room_A']),
    )
    expect(new Set(placesFor(courseOf('C2', 30), context).map((p) => p.split('/')[2]))).toEqual(
      new Set(['Room_A', 'Room_S']),
    )
  })

  it('leaves out a room that already hosts an exam in that slot (Rule 3, SR-05)', () => {
    const schedule = scheduleWith(new ExamAssignment('C0', 'Room_A', slot(0, 0), ['someone_else']))
    const places = placesFor(courseOf('C1', 1), contextFor(schedule))

    expect(places.filter((p) => p.startsWith('0/0/'))).toEqual(['0/0/Room_B'])
    expect(places.filter((p) => p.startsWith('0/1/'))).toEqual(['0/1/Room_A', '0/1/Room_B'])
  })

  it("is not limited by other students' exams, except for the rooms they use", () => {
    const schedule = scheduleWith(
      new ExamAssignment('C0', 'Room_Other', slot(0, 1), ['someone_else']),
    )
    expect(placesFor(courseOf('C1', 1), contextFor(schedule))).toHaveLength(
      daysCount * slotsPerDay * 2,
    )
  })

  it('includes relaxation slots and labels every slot like the app does (D-02)', () => {
    const candidates = generateCandidateSlots(courseOf('C1', 1), contextFor(relaxedScheduleWith()))

    expect(new Set(candidates.map((c) => c.timeSlot.slotIndex))).toEqual(
      new Set([0, 1, 2, 3, 4, LAST_RELAXED_SLOT]),
    )
    for (const { timeSlot } of candidates) {
      expect(timeSlot.timeLabel).toBe(getSlotLabel(timeSlot.slotIndex))
    }
    expect(candidates.find((c) => c.timeSlot.slotIndex === 4)?.timeSlot.timeLabel).toBe(
      'Extra slot 5',
    )
  })

  it('returns an empty list when no placement is possible', () => {
    // No single room fits the course (a split across rooms, D-04, is not generated yet).
    expect(placesFor(courseOf('C1', 41), contextFor(scheduleWith()))).toEqual([])

    // Every room of a one-slot period is taken.
    const full = new Schedule(1, 1, [
      new ExamAssignment('C0', 'Room_A', slot(0, 0), ['x']),
      new ExamAssignment('C9', 'Room_B', slot(0, 0), ['y']),
    ])
    expect(placesFor(courseOf('C1', 1), contextFor(full))).toEqual([])

    // A shared student blocks the only slot.
    const blocked = new Schedule(1, 1, [new ExamAssignment('C0', 'Room_X', slot(0, 0), ['s1'])])
    expect(placesFor(courseOf('C1', 1), contextFor(blocked))).toEqual([])
  })

  it('returns only candidates that satisfy every hard rule, and misses none', () => {
    // Independent check: on a valid partial schedule of the sample data, a (day, slot, room) is
    // returned exactly when adding it gives zero violations in the stand-in audit of SR-01..SR-05.
    const data = readSampleData()
    const schedule = new Schedule(7, 6)
    const context: CandidateContext = {
      ...contextFor(schedule, data.classrooms),
      studentsById: new Map(data.students.map((student) => [student.studentId, student])),
    }
    const place = (course: Course, timeSlot: TimeSlot, classroomId: string) =>
      new ExamAssignment(course.courseId, classroomId, timeSlot, [...course.enrolledStudentIds])

    for (const course of data.courses.slice(0, 6)) {
      const [first] = generateCandidateSlots(course, context)
      schedule.assignments.push(place(course, first.timeSlot, first.classrooms[0].classroomId))
    }
    expect(fakeValidateFullSchedule(schedule, data.classrooms)).toEqual([])

    const mismatches: string[] = []
    for (const course of data.courses.slice(6)) {
      const returned = new Set(placesFor(course, context))
      for (let day = 0; day < schedule.daysCount; day++) {
        for (let slotIndex = 0; slotIndex < schedule.slotsPerDay; slotIndex++) {
          for (const room of data.classrooms) {
            schedule.assignments.push(place(course, slot(day, slotIndex), room.classroomId))
            const valid = fakeValidateFullSchedule(schedule, data.classrooms).length === 0
            schedule.assignments.pop()
            const key = `${day}/${slotIndex}/${room.classroomId}`
            if (returned.has(key) !== valid) mismatches.push(`${course.courseId} @ ${key}`)
          }
        }
      }
    }
    expect(mismatches).toEqual([])
  })
})

describe('generateCandidateSlots with the engine [D3-4]', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lets the engine schedule the sample data with zero violations', () => {
    // validateFullSchedule is still a stub (D3-5): use the stand-in audit, as the engine tests do.
    vi.spyOn(ScheduleConstraintValidator.prototype, 'validateFullSchedule').mockImplementation(
      (schedule, _students, classrooms) => fakeValidateFullSchedule(schedule, classrooms),
    )
    const data = readSampleData()
    const result = new ExamSchedulerEngine({
      ...data,
      daysCount: DEFAULT_SCHEDULER_CONFIG.daysCount,
      slotsPerDay: DEFAULT_SCHEDULER_CONFIG.slotsPerDay,
    }).generateSchedule()

    expect(result.success).toBe(true)
    const schedule = result.schedule!
    expect(fakeValidateFullSchedule(schedule, data.classrooms)).toEqual([])
    expect(schedule.assignments.map((e) => e.courseId).sort()).toEqual(
      data.courses.map((c) => c.courseId).sort(),
    )
    // 20 pairwise conflicting exams fit only after relaxation to 7 days × 6 slots (D-01 note).
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 7, slotsPerDay: 6 })
  })
})

describe('validateFullSchedule [D3-5]', () => {
  it.todo('reports zero violations for a valid schedule')
  it.todo('reports every violation in an invalid schedule')
})

describe('buildConflictReport [D3-6]', () => {
  it.todo('lists blocked courses, affected students and the violated rule')
})
