import { describe, expect, it } from 'vitest'
import { buildCourseSchedule } from '../../src/renderer/lib/courseSchedule'
import type { ScheduleDto } from '../../src/shared/ipcTypes'

describe('D5-4 course schedule', () => {
  it('keeps every assignment and groups exams by course across an expanded period', () => {
    const schedule: ScheduleDto = {
      daysCount: 8,
      slotsPerDay: 7,
      assignments: [
        {
          courseId: 'SE302',
          classroomId: 'Room A',
          timeSlot: { dayIndex: 7, slotIndex: 6, timeLabel: '18:00' },
          studentIds: ['S1', 'S2'],
        },
        {
          courseId: 'SE201',
          classroomId: 'Room B',
          timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '09:00' },
          studentIds: ['S3'],
        },
        {
          courseId: 'SE302',
          classroomId: 'Room C',
          timeSlot: { dayIndex: 7, slotIndex: 2, timeLabel: '   ' },
          studentIds: [],
        },
      ],
    }

    const { rows, examsByCourse } = buildCourseSchedule(schedule)
    expect(rows).toEqual([
      {
        key: 0,
        courseCode: 'SE302',
        dayNumber: 8,
        slotNumber: 7,
        timeLabel: '18:00',
        classroom: 'Room A',
        studentCount: 2,
      },
      {
        key: 1,
        courseCode: 'SE201',
        dayNumber: 1,
        slotNumber: 1,
        timeLabel: '09:00',
        classroom: 'Room B',
        studentCount: 1,
      },
      {
        key: 2,
        courseCode: 'SE302',
        dayNumber: 8,
        slotNumber: 3,
        timeLabel: null,
        classroom: 'Room C',
        studentCount: 0,
      },
    ])
    expect(examsByCourse.get('SE302')).toEqual([rows[0], rows[2]])
    expect(examsByCourse.get('SE201')).toEqual([rows[1]])
  })

  it('preserves known fields when a received assignment has missing data', () => {
    const schedule = {
      daysCount: 1,
      slotsPerDay: 1,
      assignments: [{ courseId: ' ', classroomId: 'Room B', timeSlot: { slotIndex: -1 } }],
    } as ScheduleDto

    const { rows, examsByCourse } = buildCourseSchedule(schedule)
    expect(rows).toEqual([
      {
        key: 0,
        courseCode: null,
        dayNumber: null,
        slotNumber: null,
        timeLabel: null,
        classroom: 'Room B',
        studentCount: null,
      },
    ])
    expect(examsByCourse.size).toBe(0)
  })

  it('returns no rows or course options for missing or empty schedules', () => {
    const empty = { daysCount: 5, slotsPerDay: 4, assignments: [] }
    expect(buildCourseSchedule(null)).toEqual({ rows: [], examsByCourse: new Map() })
    expect(buildCourseSchedule(empty)).toEqual({ rows: [], examsByCourse: new Map() })
  })
})
