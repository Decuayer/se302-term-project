import { describe, expect, it } from 'vitest'
import type { ClassroomDto, ScheduleDto } from '../../src/shared/ipcTypes'
import {
  buildClassroomCapacityMap,
  countExamsByClassroom,
  getClassroomSlotExams,
  listClassroomIds,
} from '../../src/renderer/lib/classroomSchedule'

describe('classroomSchedule [#17]', () => {
  const classrooms: ClassroomDto[] = [
    { classroomId: 'Classroom_10', capacity: 60 },
    { classroomId: 'Classroom_01', capacity: 40 },
    { classroomId: 'Classroom_02', capacity: 30 },
  ]

  const schedule: ScheduleDto = {
    daysCount: 2,
    slotsPerDay: 2,
    assignments: [
      {
        courseId: 'CourseCode_01',
        classroomId: 'Classroom_01',
        timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '09:00–11:00' },
        studentIds: ['Std_ID_001', 'Std_ID_002'],
      },
      // Split course occupying Classroom_01 and Classroom_10 in the same slot
      {
        courseId: 'CourseCode_Big',
        classroomId: 'Classroom_01',
        timeSlot: { dayIndex: 1, slotIndex: 1, timeLabel: '11:30–13:30' },
        studentIds: ['Std_ID_001'],
      },
      {
        courseId: 'CourseCode_Big',
        classroomId: 'Classroom_10',
        timeSlot: { dayIndex: 1, slotIndex: 1, timeLabel: '11:30–13:30' },
        studentIds: ['Std_ID_002', 'Std_ID_003'],
      },
    ],
  }

  it('builds real classroom capacity map from run result classrooms', () => {
    const map = buildClassroomCapacityMap(classrooms)
    expect(map.get('Classroom_01')).toBe(40)
    expect(map.get('Classroom_02')).toBe(30)
    expect(map.get('Classroom_10')).toBe(60)
  })

  it('prefers demo capacities when in Demo Mode', () => {
    const map = buildClassroomCapacityMap(classrooms, { Classroom_01: 45 })
    expect(map.get('Classroom_01')).toBe(45)
    expect(map.has('Classroom_02')).toBe(false)
  })

  it('lists every classroom naturally including unused rooms with zero exams', () => {
    const map = buildClassroomCapacityMap(classrooms)
    expect(listClassroomIds(schedule, map)).toEqual([
      'Classroom_01',
      'Classroom_02',
      'Classroom_10',
    ])
    const counts = countExamsByClassroom(schedule)
    expect(counts.get('Classroom_01')).toBe(2)
    expect(counts.get('Classroom_02')).toBeUndefined()
    expect(counts.get('Classroom_10')).toBe(1)
  })

  it('filters slot exams cleanly for split courses across classrooms', () => {
    const splitSlot = schedule.assignments.slice(1)
    expect(getClassroomSlotExams(splitSlot, 'Classroom_01')).toHaveLength(1)
    expect(getClassroomSlotExams(splitSlot, 'Classroom_10')).toHaveLength(1)
    expect(getClassroomSlotExams(splitSlot, 'Classroom_02')).toEqual([])
  })
})
