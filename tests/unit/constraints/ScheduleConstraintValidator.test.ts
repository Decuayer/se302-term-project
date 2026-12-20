/**
 * Unit tests for the hard constraints (at least 15 scenarios required by D3-5).
 * Owner: Çağrı Taşöz - D3-1, D3-2, D3-3, D3-4, D3-5, D3-6
 * Replace each it.todo with a real test when the task is implemented.
 */
import { describe, expect, it } from 'vitest'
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
import {
  buildConflictReport,
  toConflictReportDto,
} from '../../../src/core/constraints/ConflictReport'
import { ScheduleConstraintValidator } from '../../../src/core/constraints/ScheduleConstraintValidator'
import { ExamSchedulerEngine } from '../../../src/core/engine/ExamSchedulerEngine'
import { Classroom } from '../../../src/core/models/Classroom'
import { Course } from '../../../src/core/models/Course'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { Student } from '../../../src/core/models/Student'
import { TimeSlot } from '../../../src/core/models/TimeSlot'
import { readSampleData } from '../../helpers/fakeConstraints'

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

/** The full-schedule audit (D3-5) with the default rules. */
function audit(schedule: Schedule, classrooms: Classroom[], students: Student[] = []) {
  return new ScheduleConstraintValidator().validateFullSchedule(schedule, students, classrooms)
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
    // The course is larger than all rooms together, so not even a split (D-04) can seat it.
    expect(placesFor(courseOf('C1', 81), contextFor(scheduleWith()))).toEqual([])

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

  describe('classrooms (T-0 decision D-04)', () => {
    const room = (classroomId: string, capacity: number) => new Classroom(classroomId, capacity)

    /** The candidates of one slot, as "day/slot/rooms". */
    function placesAt(places: string[], day: number, slotIndex: number): string[] {
      return places.filter((p) => p.startsWith(`${day}/${slotIndex}/`))
    }

    it('offers the smallest room that fits first within a slot', () => {
      const context = contextFor(scheduleWith(), [room('Room_40', 40), room('Room_30', 30)])
      const places = placesFor(courseOf('C1', 25), context)

      expect(placesAt(places, 0, 0)).toEqual(['0/0/Room_30', '0/0/Room_40'])
      expect(placesAt(places, 4, LAST_SLOT)).toEqual([
        `4/${LAST_SLOT}/Room_30`,
        `4/${LAST_SLOT}/Room_40`,
      ])
    })

    it('keeps the input order between rooms of the same size', () => {
      const context = contextFor(scheduleWith(), [room('Room_Y', 40), room('Room_X', 40)])

      expect(placesAt(placesFor(courseOf('C1', 25), context), 0, 0)).toEqual([
        '0/0/Room_Y',
        '0/0/Room_X',
      ])
    })

    it('splits a course that needs two rooms, using the fewest rooms and no wasted large one', () => {
      // 40 + 40 would also seat 50, but 40 + 30 does it with a smaller second room.
      const rooms = [room('R30a', 30), room('R30b', 30), room('R40a', 40), room('R40b', 40)]
      const context = contextFor(scheduleWith(), rooms)
      const candidates = generateCandidateSlots(courseOf('C1', 50), context)

      expect(candidates).toHaveLength(daysCount * slotsPerDay)
      expect(new Set(placesFor(courseOf('C1', 50), context).map((p) => p.split('/')[2]))).toEqual(
        new Set(['R40a+R30a']),
      )
      expect(candidates[0].classrooms.map((r) => r.capacity)).toEqual([40, 30])
    })

    it('splits a course that needs three rooms', () => {
      const rooms = [room('R40a', 40), room('R40b', 40), room('R30', 30), room('R20', 20)]
      const places = placesFor(courseOf('C1', 90), contextFor(scheduleWith(), rooms))

      expect(places).toHaveLength(daysCount * slotsPerDay)
      expect(placesAt(places, 0, 0)).toEqual(['0/0/R40a+R40b+R20'])
    })

    it('does not split when a room that fits is only taken in that slot', () => {
      const rooms = [room('Room_Big', 60), roomA, roomB]
      const schedule = scheduleWith(new ExamAssignment('C0', 'Room_Big', slot(0, 0), ['x']))
      const places = placesFor(courseOf('C1', 50), contextFor(schedule, rooms))

      expect(placesAt(places, 0, 0)).toEqual([])
      expect(placesAt(places, 0, 1)).toEqual(['0/1/Room_Big'])
    })

    it('splits only across rooms that are free in that slot', () => {
      const roomC = room('Room_C', 40)
      const schedule = scheduleWith(
        new ExamAssignment('C0', 'Room_A', slot(0, 0), ['x']),
        new ExamAssignment('C8', 'Room_A', slot(0, 2), ['x']),
        new ExamAssignment('C9', 'Room_B', slot(0, 2), ['y']),
      )
      const places = placesFor(courseOf('C1', 50), contextFor(schedule, [roomA, roomB, roomC]))

      expect(placesAt(places, 0, 0)).toEqual(['0/0/Room_B+Room_C'])
      expect(placesAt(places, 0, 1)).toEqual(['0/1/Room_A+Room_B'])
      // Only Room_C is free, and 40 seats cannot hold 50 students.
      expect(placesAt(places, 0, 2)).toEqual([])
    })

    it('does not split when multi-room courses are turned off', () => {
      const config = { ...DEFAULT_SCHEDULER_CONFIG, allowMultiRoomCourses: false }

      expect(
        placesFor(courseOf('C1', 50), contextFor(scheduleWith(), [roomA, roomB], config)),
      ).toEqual([])
    })

    it('offers every slot of the largest relaxed period, 10 days × 6 slots', () => {
      const period = new Schedule(relaxation.maxDaysCount, relaxation.maxSlotsPerDay)
      const lastDay = relaxation.maxDaysCount - 1
      const single = placesFor(courseOf('C1', 1), contextFor(period, [roomA]))
      const split = placesFor(courseOf('C2', 50), contextFor(period))

      expect(single).toHaveLength(60)
      expect(single.at(-1)).toBe(`${lastDay}/${LAST_RELAXED_SLOT}/Room_A`)
      expect(split).toHaveLength(60)
      expect(split.at(-1)).toBe(`${lastDay}/${LAST_RELAXED_SLOT}/Room_A+Room_B`)
    })
  })

  it('returns only candidates that satisfy every hard rule, and misses none', () => {
    // The generator and the full-schedule audit (D3-5) agree: on a valid partial schedule of the
    // sample data, a (day, slot, room) is returned exactly when adding it gives zero violations.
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
    expect(audit(schedule, data.classrooms)).toEqual([])

    const mismatches: string[] = []
    for (const course of data.courses.slice(6)) {
      const returned = new Set(placesFor(course, context))
      for (let day = 0; day < schedule.daysCount; day++) {
        for (let slotIndex = 0; slotIndex < schedule.slotsPerDay; slotIndex++) {
          for (const room of data.classrooms) {
            schedule.assignments.push(place(course, slot(day, slotIndex), room.classroomId))
            const valid = audit(schedule, data.classrooms).length === 0
            schedule.assignments.pop()
            const key = `${day}/${slotIndex}/${room.classroomId}`
            if (returned.has(key) !== valid) mismatches.push(`${course.courseId} @ ${key}`)
          }
        }
      }
    }
    expect(mismatches).toEqual([])
  }, 15_000)
})

describe('generateCandidateSlots with the engine [D3-4]', () => {
  it('lets the engine schedule the sample data with zero violations', () => {
    const data = readSampleData()
    const result = new ExamSchedulerEngine({
      ...data,
      daysCount: DEFAULT_SCHEDULER_CONFIG.daysCount,
      slotsPerDay: DEFAULT_SCHEDULER_CONFIG.slotsPerDay,
    }).generateSchedule()

    expect(result.success).toBe(true)
    const schedule = result.schedule!
    expect(audit(schedule, data.classrooms)).toEqual([])
    expect(schedule.assignments.map((e) => e.courseId).sort()).toEqual(
      data.courses.map((c) => c.courseId).sort(),
    )
    // 20 pairwise conflicting exams fit only after relaxation to 7 days × 6 slots (D-01 note).
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 7, slotsPerDay: 6 })
  })

  /** 50 students: no 40-seat room holds them alone, two together do (D-04). */
  const bigCourse = () =>
    new Course(
      'BIG',
      'BIG',
      Array.from({ length: 50 }, (_, i) => `b${i}`),
    )
  const twoRooms = () => [new Classroom('R1', 40), new Classroom('R2', 40)]

  it('places a course split across two rooms, with every student seated once (D-04)', () => {
    const course = bigCourse()
    const classrooms = twoRooms()
    const result = new ExamSchedulerEngine({
      students: [],
      courses: [course],
      classrooms,
      daysCount: DEFAULT_SCHEDULER_CONFIG.daysCount,
      slotsPerDay: DEFAULT_SCHEDULER_CONFIG.slotsPerDay,
    }).generateSchedule()

    expect(result.success).toBe(true)
    expect(result.relaxationsApplied).toEqual([])
    const parts = result.schedule!.assignments
    expect(parts.map((part) => part.classroomId)).toEqual(['R1', 'R2'])
    expect(new Set(parts.map((part) => part.timeSlot))).toHaveLength(1)
    expect(parts.map((part) => part.studentIds.length)).toEqual([40, 10])
    expect(parts.flatMap((part) => part.studentIds).sort()).toEqual(
      [...course.enrolledStudentIds].sort(),
    )
    expect(audit(result.schedule!, classrooms)).toEqual([])
  })

  it('undoes every part of a split course when the search of a period fails', () => {
    // In 1 day × 4 slots with two 40-seat rooms, BIG needs both rooms (4 split candidates) and
    // a 5-cycle of courses (A..E, each pair sharing a distinct student) satisfies every sound
    // pre-check bound (max clique = 2, max per student = 2, total room-slots = 2 + 5 <= 8), yet
    // an odd cycle cannot embed into the bipartite 4-slot gap-2 graph. MRV places BIG first,
    // search fails and undoes BIG cleanly, then relaxation adds a second day where it succeeds.
    const roots: Schedule[] = []
    let placedSplitInFirstPeriod = false
    class UndoProbe extends ExamSchedulerEngine {
      protected override backtrackSolver(courseIndex: number, schedule: Schedule): boolean {
        if (courseIndex === 0) roots.push(schedule)
        const bigParts = schedule.assignments.filter((part) => part.courseId === 'BIG').length
        if (roots.length === 1 && bigParts === 2) placedSplitInFirstPeriod = true
        return super.backtrackSolver(courseIndex, schedule)
      }
    }
    const twoDays: SchedulerConfig = {
      ...DEFAULT_SCHEDULER_CONFIG,
      relaxation: { ...DEFAULT_SCHEDULER_CONFIG.relaxation, maxSlotsPerDay: 4, maxDaysCount: 2 },
    }
    const cycle: [string, string[]][] = [
      ['A', ['s1', 's5']],
      ['B', ['s1', 's2']],
      ['C', ['s2', 's3']],
      ['D', ['s3', 's4']],
      ['E', ['s4', 's5']],
    ]
    const classrooms = twoRooms()
    const result = new UndoProbe({
      students: [],
      courses: [bigCourse(), ...cycle.map(([id, ids]) => new Course(id, id, ids))],
      classrooms,
      daysCount: 1,
      slotsPerDay: 4,
      config: twoDays,
    }).generateSchedule()

    expect(placedSplitInFirstPeriod).toBe(true)
    expect(roots).toHaveLength(2)
    expect(roots[0].assignments).toEqual([])
    // The run that succeeds holds BIG exactly twice, once per room, and nothing left over.
    expect(result.success).toBe(true)
    expect(result.relaxationsApplied).toHaveLength(1)
    expect(result.schedule!.assignments.filter((part) => part.courseId === 'BIG')).toHaveLength(2)
    expect(result.schedule!.assignments).toHaveLength(7)
    expect(audit(result.schedule!, classrooms)).toEqual([])
  })
})

describe('validateFullSchedule [D3-5]', () => {
  const rooms = [new Classroom('Classroom_01', 40), new Classroom('Classroom_02', 40)]

  function inRoom(courseId: string, classroomId: string, at: TimeSlot, studentIds: string[]) {
    return new ExamAssignment(courseId, classroomId, at, studentIds)
  }

  /** `count` student IDs: <prefix>1, <prefix>2, … */
  function ids(prefix: string, count: number): string[] {
    return Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`)
  }

  /** Violations as "rule course student-or-room", in the order they are reported. */
  function found(schedule: Schedule, classrooms: Classroom[] = rooms): string[] {
    return audit(schedule, classrooms).map(
      (v) => `${v.rule} ${v.courseId} ${v.studentId ?? v.classroomId}`,
    )
  }

  describe('valid schedules', () => {
    it('reports zero violations for an empty schedule', () => {
      expect(found(scheduleWith())).toEqual([])
    })

    it('reports zero violations for a valid schedule', () => {
      const schedule = scheduleWith(
        exam('A', slot(0, 0), ['s1', 's2']),
        exam('B', slot(0, 2), ['s1']), // two slots after A: allowed, and s1's second exam that day
        inRoom('C', 'Classroom_02', slot(0, 0), ['s3']), // same slot as A, other room and students
        exam('D', slot(1, 0), ['s1']),
      )
      expect(found(schedule)).toEqual([])
    })

    it('finds no violation in the schedule the engine generates for the sample data', () => {
      const data = readSampleData()
      const result = new ExamSchedulerEngine({ ...data, daysCount, slotsPerDay }).generateSchedule()

      // The engine audits its own result too (SR-08), so success already means zero violations.
      expect(result.success).toBe(true)
      expect(audit(result.schedule!, data.classrooms, data.students)).toEqual([])
    })
  })

  describe('student rules (SR-01, SR-02, SR-04)', () => {
    it('reports two exams of a student in the same slot, once for each course (SR-04)', () => {
      const schedule = scheduleWith(
        exam('A', slot(0, 1), ['s1']),
        inRoom('B', 'Classroom_02', slot(0, 1), ['s1']),
      )
      expect(found(schedule)).toEqual(['SR-04 A s1', 'SR-04 B s1'])
    })

    it('reports exams in consecutive slots, but not two slots apart (SR-02)', () => {
      const consecutive = scheduleWith(exam('A', slot(0, 1), ['s1']), exam('B', slot(0, 2), ['s1']))
      const twoApart = scheduleWith(exam('A', slot(0, 0), ['s1']), exam('B', slot(0, 2), ['s1']))

      expect(found(consecutive)).toEqual(['SR-02 A s1', 'SR-02 B s1'])
      expect(found(twoApart)).toEqual([])
    })

    it("does not treat a day's last slot and the next day's first slot as consecutive", () => {
      const schedule = scheduleWith(
        exam('A', slot(0, LAST_SLOT), ['s1']),
        exam('B', slot(1, 0), ['s1']),
      )
      expect(found(schedule)).toEqual([])
    })

    it('applies Rule 1 to the slots added by relaxation (D-02)', () => {
      const consecutive = relaxedScheduleWith(
        exam('A', slot(0, 4), ['s1']),
        exam('B', slot(0, LAST_RELAXED_SLOT), ['s1']),
      )
      const twoApart = relaxedScheduleWith(
        exam('A', slot(0, 3), ['s1']),
        exam('B', slot(0, LAST_RELAXED_SLOT), ['s1']),
      )

      expect(found(consecutive)).toEqual(['SR-02 A s1', 'SR-02 B s1'])
      expect(found(twoApart)).toEqual([])
    })

    it('allows two exams per student per day and reports a third for each course (SR-01)', () => {
      // slots 0, 2 and 4 of a relaxed day: Rule 1 holds, so only Rule 2 is broken
      const two = relaxedScheduleWith(exam('A', slot(0, 0), ['s1']), exam('B', slot(0, 2), ['s1']))
      const three = relaxedScheduleWith(
        exam('A', slot(0, 0), ['s1']),
        exam('B', slot(0, 2), ['s1']),
        exam('C', slot(0, 4), ['s1']),
      )

      expect(found(two)).toEqual([])
      expect(found(three)).toEqual(['SR-01 A s1', 'SR-01 B s1', 'SR-01 C s1'])
    })

    it('follows the configured limits', () => {
      const config = { ...DEFAULT_SCHEDULER_CONFIG, minSlotGapPerStudent: 3 }
      const schedule = scheduleWith(exam('A', slot(0, 0), ['s1']), exam('B', slot(0, 2), ['s1']))
      const violations = new ScheduleConstraintValidator(config).validateFullSchedule(
        schedule,
        [],
        rooms,
      )

      expect(violations.map((v) => `${v.rule} ${v.courseId}`)).toEqual(['SR-02 A', 'SR-02 B'])
    })

    it('reports a violation once even if a student is listed twice in a course', () => {
      const schedule = scheduleWith(
        exam('A', slot(0, 1), ['s1', 's1']),
        inRoom('B', 'Classroom_02', slot(0, 1), ['s1']),
      )
      expect(found(schedule)).toEqual(['SR-04 A s1', 'SR-04 B s1'])
    })
  })

  describe('room rules (SR-03, SR-05)', () => {
    it('allows a full room and reports one student more than its capacity (SR-03)', () => {
      expect(found(scheduleWith(exam('A', slot(0, 0), ids('s', 40))))).toEqual([])
      expect(found(scheduleWith(exam('A', slot(0, 0), ids('s', 41))))).toEqual([
        'SR-03 A Classroom_01',
      ])
    })

    it('reports a room that is not in the classroom list (SR-03)', () => {
      const schedule = scheduleWith(inRoom('A', 'Classroom_99', slot(0, 0), ['s1']))
      expect(found(schedule)).toEqual(['SR-03 A Classroom_99'])
    })

    it('reports two courses in the same room and slot, once for each course (SR-05)', () => {
      const schedule = scheduleWith(exam('A', slot(0, 0), ['s1']), exam('B', slot(0, 0), ['s2']))
      expect(found(schedule)).toEqual(['SR-05 A Classroom_01', 'SR-05 B Classroom_01'])
    })
  })

  describe('a course split across rooms (T-0 decision D-04)', () => {
    it('gives no violation for the parts of a split course in the same slot', () => {
      // 50 students in two 40-seat rooms, as the engine places them; x1 and y1 also sit a later
      // exam that day, so each student's own part is checked, not the other part
      const schedule = scheduleWith(
        inRoom('S', 'Classroom_01', slot(0, 0), ids('x', 40)),
        inRoom('S', 'Classroom_02', slot(0, 0), ids('y', 10)),
        exam('T', slot(0, 2), ['x1', 'y1']),
      )
      expect(found(schedule)).toEqual([])
    })

    it('checks each part against its own room, even when the rooms together are big enough', () => {
      const schedule = scheduleWith(
        inRoom('S', 'Classroom_01', slot(0, 0), ids('x', 41)),
        inRoom('S', 'Classroom_02', slot(0, 0), ids('y', 9)),
      )
      expect(found(schedule)).toEqual(['SR-03 S Classroom_01'])
    })

    it('still reports two parts of one course in the same room (SR-05)', () => {
      // each part fits on its own, but together they hold 60 students in a 40-seat room
      const schedule = scheduleWith(
        inRoom('S', 'Classroom_01', slot(0, 0), ids('x', 30)),
        inRoom('S', 'Classroom_01', slot(0, 0), ids('y', 30)),
      )
      expect(found(schedule)).toEqual(['SR-05 S Classroom_01'])
    })
  })

  describe('the report', () => {
    it('reports every violation in an invalid schedule, in schedule order', () => {
      const schedule = relaxedScheduleWith(
        exam('A', slot(0, 0), ['s1', 's2']),
        exam('B', slot(0, 0), ['s1']), // A's room and slot: SR-05, SR-04
        inRoom('C', 'Classroom_02', slot(0, 1), ['s1']), // next to A and B: SR-02
        inRoom('D', 'Classroom_99', slot(0, 4), ['s1']), // unknown room; s1's 4th exam: SR-01
      )
      expect(found(schedule)).toEqual([
        'SR-05 A Classroom_01',
        'SR-01 A s1',
        'SR-04 A s1',
        'SR-02 A s1',
        'SR-05 B Classroom_01',
        'SR-01 B s1',
        'SR-04 B s1',
        'SR-02 B s1',
        'SR-01 C s1',
        'SR-02 C s1',
        'SR-03 D Classroom_99',
        'SR-01 D s1',
      ])
    })

    it('fills the student for student rules, the room for room rules, and a readable message', () => {
      const schedule = scheduleWith(
        exam('A', slot(0, 1), ['s1']),
        inRoom('B', 'Classroom_02', slot(0, 1), ['s1', ...ids('x', 40)]),
      )
      const violations = audit(schedule, rooms)

      expect(violations[0]).toEqual({
        rule: 'SR-04',
        courseId: 'A',
        studentId: 's1',
        classroomId: null,
        message: 's1 has A and B in the same slot (day 1, slot 2).',
      })
      expect(violations.find((v) => v.rule === 'SR-03')).toEqual({
        rule: 'SR-03',
        courseId: 'B',
        studentId: null,
        classroomId: 'Classroom_02',
        message: 'B seats 41 students in Classroom_02 at day 1, slot 2, which holds 40.',
      })
    })

    it('names the day and slot in every message', () => {
      const schedule = relaxedScheduleWith(
        exam('A', slot(1, 0), ['s1', ...ids('x', 40)]), // over capacity: SR-03
        exam('B', slot(1, 0), ['s1']), // A's room and slot: SR-05, SR-04
        inRoom('C', 'Classroom_99', slot(1, 1), ['s1']), // unknown room, next to A: SR-03, SR-02
      )
      const violations = audit(schedule, rooms)

      expect(new Set(violations.map((v) => v.rule)).size).toBe(5)
      for (const { rule, message } of violations) {
        // SR-01 is a rule about the whole day, so it names no slot
        expect(message).toMatch(rule === 'SR-01' ? /day 2/ : /day 2, slot [12]/)
      }
      expect(violations.find((v) => v.classroomId === 'Classroom_99')?.message).toBe(
        'C uses Classroom_99 at day 2, slot 2, which is not in the classroom list.',
      )
    })

    it('reports the same clash again when it happens in another slot', () => {
      // not a valid split (D-04 keeps the parts in one slot), but nothing may be hidden
      const schedule = scheduleWith(
        exam('A', slot(0, 0), ['s1']),
        exam('A', slot(1, 0), ['s2']),
        exam('B', slot(0, 0), ['s3']),
        exam('C', slot(1, 0), ['s4']),
      )
      expect(found(schedule)).toEqual([
        'SR-05 A Classroom_01',
        'SR-05 A Classroom_01',
        'SR-05 B Classroom_01',
        'SR-05 C Classroom_01',
      ])
    })

    it('does not change the schedule it audits', () => {
      const assignments = [
        exam('A', slot(0, 0), ['s1']),
        exam('B', slot(0, 0), ['s1']),
        exam('C', slot(0, 1), ids('x', 50)),
      ]
      const schedule = scheduleWith(...assignments)

      expect(audit(schedule, rooms).length).toBeGreaterThan(0)
      expect(schedule.assignments).toHaveLength(assignments.length)
      schedule.assignments.forEach((part, i) => expect(part).toBe(assignments[i]))
      expect(schedule.assignments[2].studentIds).toHaveLength(50)
    })
  })
})

describe('buildConflictReport [D3-6]', () => {
  it('lists blocked courses, affected students and grouped violated rules from validator violations', () => {
    const c1 = new Course('C1', 'C1', ['s1', 's2'])
    const c2 = new Course('C2', 'C2', ['s1', 's3'])
    const schedule = scheduleWith(
      exam('C1', slot(0, 0), ['s1', 's2']),
      exam('C2', slot(0, 1), ['s1', 's3']),
    )
    const violations = audit(schedule, [new Classroom('Classroom_01', 40)])
    const report = buildConflictReport([c1, c2], schedule, violations)

    expect(report.blockedCourseIds).toEqual(['C1', 'C2'])
    expect(report.affectedStudentIds).toEqual(['s1'])
    expect(report.reasons.length).toBeGreaterThanOrEqual(2)
    expect(report.reasons.every((reason) => reason.rule === 'SR-02')).toBe(true)
    expect(report.reasons[0].detail).toContain('s1')
  })

  it('summarizes multiple violations of the same rule for a single course concisely', () => {
    const c1 = new Course('C1', 'C1', ['s1', 's2', 's3', 's4'])
    const schedule = scheduleWith(
      exam('C1', slot(0, 0), ['s1', 's2', 's3', 's4']),
      exam('C2', slot(0, 0), ['s1', 's2', 's3', 's4']),
    )
    const violations = audit(schedule, [new Classroom('Classroom_01', 40)]).filter(
      (v) => v.courseId === 'C1',
    )
    const report = buildConflictReport([c1], schedule, violations)

    expect(report.blockedCourseIds).toEqual(['C1'])
    expect(report.affectedStudentIds).toEqual(['s1', 's2', 's3', 's4'])
    const sr04 = report.reasons.find((r) => r.rule === 'SR-04')
    expect(sr04?.detail).toContain('4 violations affecting 4 student(s)')
    expect(sr04?.detail).toContain('+1 more')
    const sr05 = report.reasons.find((r) => r.rule === 'SR-05')
    expect(sr05).toBeDefined()
  })

  it('explains capacity failure (SR-03) when a single course cannot fit an empty schedule', () => {
    const big = new Course('BIG', 'BIG', ['s1', 's2', 's3'])
    const report = buildConflictReport([big], new Schedule(5, 4), [])

    expect(report.blockedCourseIds).toEqual(['BIG'])
    expect(report.affectedStudentIds).toEqual(['s1', 's2', 's3'])
    expect(report.reasons).toHaveLength(1)
    expect(report.reasons[0].rule).toBe('SR-03')
    expect(report.reasons[0].detail).toContain('3 enrolled student(s)')
  })

  it('explains clique period overflow (SR-02) when mutually conflicting courses cannot fit', () => {
    const courses = [
      new Course('C1', 'C1', ['s1']),
      new Course('C2', 'C2', ['s1']),
      new Course('C3', 'C3', ['s1']),
    ]
    const report = buildConflictReport(courses, new Schedule(1, 2), [])

    expect(report.blockedCourseIds).toEqual(['C1', 'C2', 'C3'])
    expect(report.affectedStudentIds).toEqual(['s1'])
    expect(report.reasons).toHaveLength(3)
    expect(report.reasons.every((r) => r.rule === 'SR-02')).toBe(true)
    expect(report.reasons[0].detail).toContain('3 mutually conflicting courses')
  })

  it('diagnoses student overlap vs room exhaustion against a non-empty partial schedule', () => {
    const partial = new Schedule(1, 2, [exam('PLACED', slot(0, 0), ['s1', 's2'])])
    const blockedStudent = new Course('BLOCKED_STU', 'BLOCKED_STU', ['s2', 's9'])
    const blockedRoom = new Course('BLOCKED_ROOM', 'BLOCKED_ROOM', ['s5', 's6'])

    const studentReport = buildConflictReport([blockedStudent], partial, [])
    expect(studentReport.affectedStudentIds).toEqual(['s2'])
    expect(studentReport.reasons[0].rule).toBe('SR-02/SR-04')
    expect(studentReport.reasons[0].detail).toContain('PLACED')

    const roomReport = buildConflictReport([blockedRoom], partial, [])
    expect(roomReport.affectedStudentIds).toEqual(['s5', 's6'])
    expect(roomReport.reasons[0].rule).toBe('SR-03/SR-05')
  })

  describe('diagnosis of a blocked course', () => {
    const noRelaxation: SchedulerConfig = { ...DEFAULT_SCHEDULER_CONFIG, allowRelaxation: false }

    /** Runs the real engine on a fixed period with equal rooms of 10 seats. */
    function generate(enrolment: Record<string, string[]>, roomCount: number, period: Schedule) {
      return new ExamSchedulerEngine({
        students: [],
        courses: Object.entries(enrolment).map(([id, ids]) => new Course(id, id, ids)),
        classrooms: Array.from({ length: roomCount }, (_, i) => new Classroom(`R${i + 1}`, 10)),
        daysCount: period.daysCount,
        slotsPerDay: period.slotsPerDay,
        config: noRelaxation,
      }).generateSchedule()
    }

    it('blames the rooms, not only the students, when one more room would solve it', () => {
      // A 4-cycle passes all sound pre-checks in 1 day × 4 slots with 1 room (4 <= 4 slots,
      // clique = 2, max per student = 2), succeeds with 2 rooms, and with 1 room leaves the
      // 4th course blocked by students in 3 slots and by the single occupied room in 1 slot.
      const ring = { A: ['ab', 'da'], B: ['ab', 'bc'], C: ['bc', 'cd'], D: ['cd', 'da'] }
      const period = new Schedule(1, 4)

      expect(generate(ring, 2, period).success).toBe(true)
      const result = generate(ring, 1, period)
      expect(result.success).toBe(false)
      expect(result.schedule).toBeNull()
      expect(result.conflictReport!.blockedCourseIds).toHaveLength(1)
      const [students, rooms, ...rest] = result.conflictReport!.reasons
      expect(rest).toEqual([])
      expect(students.rule).toBe('SR-02/SR-04')
      expect(students.detail).toContain('3 of 4 slots')
      expect(rooms.rule).toBe('SR-03/SR-05')
      expect(rooms.detail).toContain('1 of 4 slots')
    })

    it('blames only the rooms when no student has another exam', () => {
      const separate = { A: ['a'], B: ['b'], C: ['c'], D: ['d'] }
      const { conflictReport } = generate(separate, 1, new Schedule(1, 3))

      expect(new Set(conflictReport!.reasons.map(({ rule }) => rule))).toEqual(
        new Set(['SR-03/SR-05']),
      )
      expect(conflictReport!.reasons[0].detail).toContain('1 day × 3 slots')
    })

    it.each([
      // two exams at slots 0 and 5 fill the day; slots 2 and 3 break no other rule
      { rule: 'SR-01/SR-02/SR-04', placed: [0, 5], slots: 6 },
      { rule: 'SR-02/SR-04', placed: [0], slots: 2 },
      { rule: 'SR-04', placed: [0], slots: 1 },
    ])('names exactly the student rules that apply: $rule', ({ rule, placed, slots }) => {
      const exams = placed.map((slotIndex, i) => exam(`P${i}`, slot(0, slotIndex), ['s1']))
      const partial = new Schedule(1, slots, exams)
      const report = buildConflictReport([new Course('X', 'X', ['s1'])], partial, [])

      expect(report.reasons).toHaveLength(1)
      expect(report.reasons[0].rule).toBe(rule)
      expect(report.reasons[0].detail).toContain(`${slots} of ${slots} slots`)
    })

    it('lists only the students whose exams rule out a slot', () => {
      const partial = new Schedule(1, 1, [
        exam('P', slot(0, 0), ['s1', 'other']),
        exam('Q', slot(0, 0), ['unrelated']),
      ])
      const report = buildConflictReport([new Course('X', 'X', ['s1', 's2'])], partial, [])

      expect(report.affectedStudentIds).toEqual(['s1'])
      expect(report.reasons[0].detail).toContain('1 student(s) (s1) with exams in P.')
    })

    it('lists every enrolled student when the rooms are part of the cause', () => {
      // day 1 is ruled out by s1, day 2 is free for everyone
      const partial = new Schedule(2, 1, [exam('P', slot(0, 0), ['s1'])])
      const report = buildConflictReport([new Course('X', 'X', ['s1', 's2'])], partial, [])

      expect(report.affectedStudentIds).toEqual(['s1', 's2'])
      expect(report.reasons.map(({ rule }) => rule)).toEqual(['SR-04', 'SR-03/SR-05'])
    })

    it('leaves out students who take only one course of a conflicting group', () => {
      const group = ['A', 'B', 'C'].map((id) => new Course(id, id, ['shared', `only-${id}`]))
      const report = buildConflictReport(group, new Schedule(1, 4), [])

      expect(report.blockedCourseIds).toEqual(['A', 'B', 'C'])
      expect(report.affectedStudentIds).toEqual(['shared'])
    })

    it('counts a student listed twice in a course once', () => {
      const group = [new Course('A', 'A', ['s1', 's2', 's2']), new Course('B', 'B', ['s1'])]
      const report = buildConflictReport(group, new Schedule(1, 1), [])

      expect(report.affectedStudentIds).toEqual(['s1'])
    })

    it('gives every blocked course a reason', () => {
      const partial = new Schedule(1, 2, [exam('P', slot(0, 0), ['s1'])])
      const blocked = [new Course('X', 'X', ['s1']), new Course('Y', 'Y', ['s2'])]
      const { blockedCourseIds, reasons } = buildConflictReport(blocked, partial, [])

      expect(blockedCourseIds).toEqual(['X', 'Y'])
      expect(reasons.map(({ courseId }) => courseId)).toEqual(['X', 'Y'])
    })

    it('writes the period in the singular and the plural', () => {
      const detail = (period: Schedule) =>
        buildConflictReport([new Course('X', 'X', ['s1'])], period, []).reasons[0].detail

      expect(detail(new Schedule(1, 1))).toContain('in 1 day × 1 slot.')
      expect(detail(new Schedule(2, 3))).toContain('in 2 days × 3 slots.')
    })

    it('does not change the course or the partial schedule', () => {
      const course = new Course('X', 'X', ['s2', 's1'])
      const partial = new Schedule(2, 2, [exam('P', slot(0, 0), ['s1'])])
      const before = structuredClone({ course, partial })
      buildConflictReport([course], partial, [])

      expect(structuredClone({ course, partial })).toEqual(before)
    })
  })

  it('converts a ConflictReport to a defensive plain DTO copy', () => {
    const report = buildConflictReport([new Course('C1', 'C1', ['s1'])], new Schedule(5, 4), [])
    const dto = toConflictReportDto(report)
    expect(dto).toEqual(report)
    dto.blockedCourseIds.push('MUTATED')
    dto.reasons[0].detail = 'CHANGED'
    expect(report.blockedCourseIds).toEqual(['C1'])
    expect(report.reasons[0].detail).not.toBe('CHANGED')
  })
})
