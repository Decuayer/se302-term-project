import { describe, expect, it } from 'vitest'
import fixtures from '../../src/renderer/demo/fixtures.json'
import {
  indexStudentExams,
  listStudentIds,
  summarizeDay,
  summarizeStudentExams,
  type StudentExam,
} from '../../src/renderer/lib/studentSchedule'
import type { ScheduleDto } from '../../src/shared/ipcTypes'

describe('Student Schedule view model', () => {
  it('lists only the selected sample student’s exams in day and slot order', () => {
    const studentId = 'Std_ID_002'
    const byStudent = indexStudentExams(fixtures.schedule)
    const expected = fixtures.schedule.assignments
      .filter((assignment) => assignment.studentIds.includes(studentId))
      .sort(
        (a, b) =>
          a.timeSlot.dayIndex - b.timeSlot.dayIndex || a.timeSlot.slotIndex - b.timeSlot.slotIndex,
      )
    const result = summarizeStudentExams(byStudent.get(studentId) ?? [])

    expect(expected.length).toBeGreaterThan(0)
    expect(result.rows.map(({ courseId }) => courseId)).toEqual(
      expected.map(({ courseId }) => courseId),
    )
    expect(result.dayCount).toBe(new Set(expected.map(({ timeSlot }) => timeSlot.dayIndex)).size)
    expect(byStudent.has('unknown')).toBe(false)
  })

  it('deduplicates repeated IDs and flags timing issues only within the same day', () => {
    const placements = [
      [0, 4],
      [0, 4],
      [0, 5],
      [1, 0],
      [1, 3],
      [6, 5],
    ]
    const schedule: ScheduleDto = {
      daysCount: 7,
      slotsPerDay: 6,
      assignments: placements.map(([dayIndex, slotIndex], index) => ({
        courseId: `COURSE-${index}`,
        classroomId: 'ROOM',
        timeSlot: { dayIndex, slotIndex, timeLabel: '' },
        studentIds: ['S1', 'S1', ' '],
      })),
    }
    const byStudent = indexStudentExams(schedule)
    const result = summarizeStudentExams(byStudent.get('S1') ?? [])

    expect([...byStudent.keys()]).toEqual(['S1'])
    expect(result.rows).toHaveLength(6)
    expect(result.rows.at(-1)).toMatchObject({ dayIndex: 6, slotIndex: 5 })
    expect(result.dayCount).toBe(3)
    expect(result.issues).toEqual([
      { type: 'dailyLimit', dayIndex: 0 },
      { type: 'sameSlot', dayIndex: 0 },
      { type: 'consecutive', dayIndex: 0 },
    ])
  })

  it('reports missing timing separately from flags and accepts an absent schedule', () => {
    expect(indexStudentExams(null).size).toBe(0)
    expect(indexStudentExams({ daysCount: 1, slotsPerDay: 1, assignments: [] }).size).toBe(0)

    const schedule: ScheduleDto = {
      daysCount: 1,
      slotsPerDay: 1,
      assignments: [
        {
          courseId: 'COURSE',
          classroomId: '',
          timeSlot: { dayIndex: -1, slotIndex: 0, timeLabel: '' },
          studentIds: ['S1'],
        },
      ],
    }
    expect(summarizeStudentExams(indexStudentExams(schedule).get('S1') ?? [])).toMatchObject({
      dayCount: 0,
      incompleteDays: true,
      incompleteTiming: true,
      issues: [],
    })
  })
})

describe('Student calendar day summary (D6-3)', () => {
  const examsAt = (...slots: (number | null)[]): StudentExam[] =>
    slots.map((slotIndex, index) => ({
      key: String(index),
      courseId: `COURSE-${index}`,
      classroomId: 'ROOM',
      dayIndex: 0,
      slotIndex,
      timeLabel: '',
    }))

  it('marks the empty slots between two exams as gaps', () => {
    expect(summarizeDay(examsAt(0, 2)).gapSlots).toEqual([1])
    expect(summarizeDay(examsAt(3, 0)).gapSlots).toEqual([1, 2])
  })

  it('finds no gap for zero or one exam, or for back-to-back exams', () => {
    expect(summarizeDay([]).gapSlots).toEqual([])
    expect(summarizeDay(examsAt(2)).gapSlots).toEqual([])
    expect(summarizeDay(examsAt(1, 2)).gapSlots).toEqual([])
  })

  it('ignores exams without a slot when looking for gaps', () => {
    expect(summarizeDay(examsAt(0, null, 2)).gapSlots).toEqual([1])
  })

  it('counts the exams of the day for the "x / 2" badge and flags more than two', () => {
    expect(summarizeDay([])).toMatchObject({ examCount: 0, overLimit: false })
    expect(summarizeDay(examsAt(0, 2))).toMatchObject({ examCount: 2, overLimit: false })
    expect(summarizeDay(examsAt(0, 2, 4))).toMatchObject({ examCount: 3, overLimit: true })
  })
})

describe('Student calendar day summary on a relaxed period (D6-3, D-02)', () => {
  // 2 days × 6 slots, as produced after relaxation; slot 4 and 5 are the extra slots
  const schedule: ScheduleDto = {
    daysCount: 2,
    slotsPerDay: 6,
    assignments: [
      { course: 'C1', day: 0, slot: 0, label: '09:00–11:00' },
      { course: 'C2', day: 0, slot: 5, label: 'Extra slot 6' },
      { course: 'C3', day: 1, slot: 0, label: '09:00–11:00' },
      { course: 'C4', day: 1, slot: 4, label: 'Extra slot 5' },
    ].map(({ course, day, slot, label }) => ({
      courseId: course,
      classroomId: 'Classroom_01',
      timeSlot: { dayIndex: day, slotIndex: slot, timeLabel: label },
      studentIds: ['Std_ID_001'],
    })),
  }
  const exams = indexStudentExams(schedule).get('Std_ID_001') ?? []
  // the view passes the exams of one day to each card
  const day = (dayIndex: number) => summarizeDay(exams.filter((e) => e.dayIndex === dayIndex))

  it('finds gaps up to the extra slots within each day', () => {
    expect(day(0)).toMatchObject({ examCount: 2, overLimit: false, gapSlots: [1, 2, 3, 4] })
    expect(day(1)).toMatchObject({ examCount: 2, overLimit: false, gapSlots: [1, 2, 3] })
  })

  it('never treats the last slot of a day and the first slot of the next day as adjacent', () => {
    // day 0 ends in slot 5 and day 1 starts in slot 0: no consecutive-slot issue is raised
    expect(summarizeStudentExams(exams).issues).toEqual([])
    expect(day(1).gapSlots).not.toContain(5)
  })

  it('keeps the extra slot labels of D-02', () => {
    expect(exams.map((e) => e.timeLabel)).toEqual([
      '09:00–11:00',
      'Extra slot 6',
      '09:00–11:00',
      'Extra slot 5',
    ])
  })
})

describe('Student search list (FR-10)', () => {
  const compare = new Intl.Collator('en', { numeric: true }).compare
  const schedule: ScheduleDto = {
    daysCount: 1,
    slotsPerDay: 2,
    assignments: [
      {
        courseId: 'C1',
        classroomId: 'R1',
        timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '09:00' },
        studentIds: ['Std_ID_002', 'Std_ID_010'],
      },
    ],
  }
  const byStudent = indexStudentExams(schedule)

  it('offers a student who has no exams', () => {
    const ids = listStudentIds(['Std_ID_002', 'Std_ID_003', 'Std_ID_010'], byStudent, compare)
    expect(ids).toEqual(['Std_ID_002', 'Std_ID_003', 'Std_ID_010'])
    expect(byStudent.get('Std_ID_003')).toBeUndefined()
  })

  it('keeps scheduled students, merges duplicates and drops blank IDs', () => {
    expect(listStudentIds([' Std_ID_002 ', '', 'Std_ID_001'], byStudent, compare)).toEqual([
      'Std_ID_001',
      'Std_ID_002',
      'Std_ID_010',
    ])
  })

  it('offers all 250 sample students, although only 239 have exams', () => {
    const allIds = Array.from(
      { length: 250 },
      (_, index) => `Std_ID_${String(index + 1).padStart(3, '0')}`,
    )
    const demoSchedule = fixtures.schedule as ScheduleDto
    const scheduled = indexStudentExams(demoSchedule)
    expect(scheduled.size).toBe(239)
    expect(listStudentIds(allIds, scheduled, compare)).toHaveLength(250)
  })
})
