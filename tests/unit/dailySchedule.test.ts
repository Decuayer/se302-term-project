import { describe, expect, it } from 'vitest'
import { dailyCellKey, indexDailySchedule } from '../../src/renderer/lib/dailySchedule'
import type { ScheduleDto } from '../../src/shared/ipcTypes'

describe('Daily slot matrix', () => {
  it('indexes every in-range assignment and preserves expanded dimensions', () => {
    const schedule: ScheduleDto = {
      daysCount: 7,
      slotsPerDay: 6,
      assignments: [
        {
          courseId: 'CourseCode_01',
          classroomId: 'Classroom_01',
          timeSlot: { dayIndex: 6, slotIndex: 5, timeLabel: '16:00' },
          studentIds: ['Std_ID_001', 'Std_ID_002'],
        },
      ],
    }

    const result = indexDailySchedule(schedule)
    expect(result.rows).toHaveLength(6)
    expect(result.rows[5]).toEqual({ slotIndex: 5, timeLabel: '16:00' })
    expect(result.assignmentsByCell.get(dailyCellKey(6, 5))?.[0]).toMatchObject({
      courseId: 'CourseCode_01',
      classroomId: 'Classroom_01',
    })
  })

  it('keeps multiple exams in one slot and ignores assignments outside the matrix', () => {
    const assignment = {
      courseId: 'CourseCode_02',
      classroomId: 'Classroom_02',
      timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '' },
      studentIds: ['Std_ID_003'],
    }
    const schedule: ScheduleDto = {
      daysCount: 1,
      slotsPerDay: 1,
      assignments: [
        assignment,
        { ...assignment, courseId: 'CourseCode_03' },
        { ...assignment, courseId: 'Outside', timeSlot: { ...assignment.timeSlot, dayIndex: 1 } },
      ],
    }

    const result = indexDailySchedule(schedule)
    expect(result.rows).toEqual([{ slotIndex: 0, timeLabel: null }])
    expect(result.assignmentsByCell.get(dailyCellKey(0, 0))).toHaveLength(2)
    expect(result.assignmentsByCell.has(dailyCellKey(1, 0))).toBe(false)
  })
})
