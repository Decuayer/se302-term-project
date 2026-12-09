/**
 * Unit tests for the hard constraints (at least 15 scenarios required by D3-5).
 * Owner: Çağrı Taşöz - D3-1, D3-2, D3-3, D3-4, D3-5, D3-6
 * Replace each it.todo with a real test when the task is implemented.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULER_CONFIG, getSlotLabel } from '../../../src/core/config/defaults'
import { ScheduleConstraintValidator } from '../../../src/core/constraints/ScheduleConstraintValidator'
import { Classroom } from '../../../src/core/models/Classroom'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { Student } from '../../../src/core/models/Student'
import { TimeSlot } from '../../../src/core/models/TimeSlot'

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
