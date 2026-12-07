import { describe, expect, it } from 'vitest'
import fixtures from '../../src/renderer/demo/fixtures.json'
import { indexStudentExams, summarizeStudentExams } from '../../src/renderer/lib/studentSchedule'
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
