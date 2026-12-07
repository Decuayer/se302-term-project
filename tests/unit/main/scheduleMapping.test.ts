import { describe, expect, it } from 'vitest'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { TimeSlot } from '../../../src/core/models/TimeSlot'
import { scheduleFromDto, toSchedulerRunResponse } from '../../../src/main/ipc/scheduleMapping'
import type { ScheduleDto, WorkerRunPayload, WorkerRunResult } from '../../../src/shared/ipcTypes'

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

describe('toSchedulerRunResponse [#13]', () => {
  const payload: WorkerRunPayload = {
    studentIds: ['Std_ID_001', 'Std_ID_002', 'Std_ID_003'],
    courses: [{ courseId: 'CourseCode_01', enrolledStudentIds: ['Std_ID_001'] }],
    classrooms: [
      { classroomId: 'Classroom_01', capacity: 40 },
      { classroomId: 'Classroom_02', capacity: 25 },
    ],
    daysCount: 5,
    slotsPerDay: 4,
  }
  const result: WorkerRunResult = {
    success: true,
    schedule: {
      daysCount: 5,
      slotsPerDay: 4,
      assignments: [
        {
          courseId: 'CourseCode_01',
          classroomId: 'Classroom_01',
          timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '09:00–11:00' },
          studentIds: ['Std_ID_001'],
        },
      ],
    },
    relaxationsApplied: [],
    conflictReport: null,
    stats: null,
    errorMessage: null,
  }

  it('keeps the worker result and adds every imported classroom and student', () => {
    const response = toSchedulerRunResponse(result, payload)

    expect(response).toEqual({
      ...result,
      classrooms: [
        { classroomId: 'Classroom_01', capacity: 40 },
        { classroomId: 'Classroom_02', capacity: 25 },
      ],
      studentIds: ['Std_ID_001', 'Std_ID_002', 'Std_ID_003'],
    })
  })

  it('includes classrooms and students that have no exam', () => {
    const response = toSchedulerRunResponse(result, payload)
    const examRooms = new Set(response.schedule?.assignments.map((exam) => exam.classroomId))
    const examStudents = new Set(response.schedule?.assignments.flatMap((exam) => exam.studentIds))

    expect(response.classrooms.some(({ classroomId }) => !examRooms.has(classroomId))).toBe(true)
    expect(response.studentIds.filter((id) => !examStudents.has(id))).toEqual([
      'Std_ID_002',
      'Std_ID_003',
    ])
  })

  it('shares no arrays or objects with the payload', () => {
    const response = toSchedulerRunResponse(result, payload)

    expect(response.studentIds).not.toBe(payload.studentIds)
    expect(response.classrooms).not.toBe(payload.classrooms)
    expect(response.classrooms[0]).not.toBe(payload.classrooms[0])
  })

  it('produces plain data that survives structuredClone and JSON', () => {
    const response = toSchedulerRunResponse(result, payload)

    expect(structuredClone(response)).toEqual(response)
    expect(JSON.parse(JSON.stringify(response))).toEqual(response)
  })
})
