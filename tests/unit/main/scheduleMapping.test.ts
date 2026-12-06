import { describe, expect, it } from 'vitest'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { TimeSlot } from '../../../src/core/models/TimeSlot'
import { scheduleFromDto } from '../../../src/main/ipc/scheduleMapping'
import type { ScheduleDto } from '../../../src/shared/ipcTypes'

describe('scheduleFromDto', () => {
  it('rebuilds Schedule, ExamAssignment and TimeSlot instances from the plain DTO', () => {
    const dto: ScheduleDto = {
      daysCount: 5,
      slotsPerDay: 4,
      assignments: [
        {
          courseId: 'CourseCode_01',
          classroomId: 'Classroom_01',
          timeSlot: { dayIndex: 1, slotIndex: 2, timeLabel: '14:00' },
          studentIds: ['Std_ID_001', 'Std_ID_002'],
        },
      ],
    }

    const schedule = scheduleFromDto(dto)

    expect(schedule).toBeInstanceOf(Schedule)
    expect(schedule.daysCount).toBe(5)
    expect(schedule.slotsPerDay).toBe(4)
    const [assignment] = schedule.assignments
    expect(assignment).toBeInstanceOf(ExamAssignment)
    expect(assignment.timeSlot).toBeInstanceOf(TimeSlot)
    expect(assignment).toMatchObject(dto.assignments[0])
    // The student list is copied, not shared with the DTO.
    expect(assignment.studentIds).not.toBe(dto.assignments[0].studentIds)
  })
})
