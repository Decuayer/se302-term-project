/**
 * Unit tests for the domain models and Schedule query methods.
 * Owners: Mehmet Çağan Karataş (Student, Course, Classroom - D2-1..D2-3),
 *         Alp Salın (Schedule - D4-2)
 * Replace each it.todo with a real test when the task is implemented.
 */
import { describe, expect, it } from 'vitest'
import { Course } from '../../../src/core/models/Course'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { Student } from '../../../src/core/models/Student'
import { TimeSlot } from '../../../src/core/models/TimeSlot'

function exam(
  courseId: string,
  classroomId: string,
  day: number,
  slot: number,
  studentIds: string[],
): ExamAssignment {
  return new ExamAssignment(courseId, classroomId, new TimeSlot(day, slot, `L${slot}`), studentIds)
}

/** Assignments deliberately out of time order; C3 is split across two rooms (D-04). */
function sampleSchedule(): Schedule {
  return new Schedule(3, 4, [
    exam('C1', 'R1', 2, 0, ['s1', 's2']),
    exam('C2', 'R2', 0, 2, ['s1']),
    exam('C3', 'R1', 0, 0, ['s2']),
    exam('C3', 'R3', 0, 0, ['s3']),
    exam('C4', 'R1', 1, 3, ['s1', 's3']),
  ])
}

describe('Student / Course [D2-3]', () => {
  it('Student.addCourse ignores duplicate course codes', () => {
    const student = new Student('Std_ID_001')
    student.addCourse('CourseCode_01')
    student.addCourse('CourseCode_02')
    student.addCourse('CourseCode_01')
    expect(student.enrolledCourseIds).toEqual(['CourseCode_01', 'CourseCode_02'])
  })

  it('Course.registeredCount equals the number of unique students', () => {
    expect(new Course('CourseCode_01').registeredCount).toBe(0)
    const course = new Course('CourseCode_01', 'CourseCode_01', [
      'Std_ID_001',
      'Std_ID_002',
      'Std_ID_001',
    ])
    expect(course.registeredCount).toBe(2)
  })
})

describe('Schedule queries [D4-2]', () => {
  it("getExamsByStudent returns only that student's exams ordered by day and slot", () => {
    const exams = sampleSchedule().getExamsByStudent('s1')

    expect(exams.map((e) => e.courseId)).toEqual(['C2', 'C4', 'C1'])
    expect(sampleSchedule().getExamsByStudent('unknown')).toEqual([])
  })

  it("getExamsByClassroom returns only that room's exams", () => {
    const exams = sampleSchedule().getExamsByClassroom('R1')

    expect(exams.every((e) => e.classroomId === 'R1')).toBe(true)
    expect(exams.map((e) => e.courseId)).toEqual(['C3', 'C4', 'C1'])
    expect(sampleSchedule().getExamsByClassroom('R9')).toEqual([])
  })

  it('getExamsByCourse returns the course assignment', () => {
    const exams = sampleSchedule().getExamsByCourse('C1')

    expect(exams).toHaveLength(1)
    expect(exams[0].classroomId).toBe('R1')
    expect(exams[0].studentIds).toEqual(['s1', 's2'])
  })

  it('getExamsByCourse returns every part of a split course (D-04)', () => {
    const exams = sampleSchedule().getExamsByCourse('C3')

    expect(exams.map((e) => e.classroomId)).toEqual(['R1', 'R3'])
    expect(exams.every((e) => e.timeSlot.dayIndex === 0 && e.timeSlot.slotIndex === 0)).toBe(true)
    expect(exams.flatMap((e) => e.studentIds)).toEqual(['s2', 's3'])
  })

  it('getExamsByCourse returns an empty array for an unscheduled course', () => {
    expect(sampleSchedule().getExamsByCourse('C9')).toEqual([])
  })

  it('getExamsByDayAndSlot returns every exam in that slot', () => {
    const exams = sampleSchedule().getExamsByDayAndSlot(0, 0)

    expect(exams.map((e) => `${e.courseId}@${e.classroomId}`)).toEqual(['C3@R1', 'C3@R3'])
    expect(sampleSchedule().getExamsByDayAndSlot(0, 1)).toEqual([])
  })

  it('does not reorder the stored assignments', () => {
    const schedule = sampleSchedule()
    const before = [...schedule.assignments]
    schedule.getExamsByStudent('s1')
    schedule.getExamsByClassroom('R1')

    expect(schedule.assignments).toEqual(before)
  })

  it('toDto produces a plain serializable object', () => {
    const schedule = sampleSchedule()
    const dto = schedule.toDto()

    expect(dto.daysCount).toBe(3)
    expect(dto.slotsPerDay).toBe(4)
    expect(dto.assignments[0]).toEqual({
      courseId: 'C1',
      classroomId: 'R1',
      timeSlot: { dayIndex: 2, slotIndex: 0, timeLabel: 'L0' },
      studentIds: ['s1', 's2'],
    })
    // no class instances: survives structured cloning used by IPC
    expect(structuredClone(dto)).toEqual(dto)
    expect(Object.getPrototypeOf(dto.assignments[0])).toBe(Object.prototype)
    expect(Object.getPrototypeOf(dto.assignments[0].timeSlot)).toBe(Object.prototype)
    // student lists are copied, not shared
    dto.assignments[0].studentIds.push('x')
    expect(schedule.assignments[0].studentIds).toEqual(['s1', 's2'])
  })
})

describe('Schedule.isRoomFree [D3-3]', () => {
  it('returns false for a room that already hosts an exam in that slot', () => {
    expect(sampleSchedule().isRoomFree('R2', 0, 2)).toBe(false)
  })

  it('returns true for the same room in another slot or on another day', () => {
    expect(sampleSchedule().isRoomFree('R2', 0, 3)).toBe(true)
    expect(sampleSchedule().isRoomFree('R2', 1, 2)).toBe(true)
  })

  it('returns true for another room in the same slot', () => {
    expect(sampleSchedule().isRoomFree('R1', 0, 2)).toBe(true)
  })

  it('treats each part of a split course as occupying only its own room (D-04)', () => {
    const schedule = sampleSchedule()
    expect(schedule.isRoomFree('R1', 0, 0)).toBe(false)
    expect(schedule.isRoomFree('R3', 0, 0)).toBe(false)
    expect(schedule.isRoomFree('R2', 0, 0)).toBe(true)
  })

  it('returns true for every room in an empty schedule', () => {
    expect(new Schedule(3, 4).isRoomFree('R1', 0, 0)).toBe(true)
  })

  it('follows assignments that are added and undone', () => {
    const schedule = new Schedule(3, 4)
    schedule.assignments.push(exam('C1', 'R1', 0, 1, ['s1']))
    expect(schedule.isRoomFree('R1', 0, 1)).toBe(false)

    schedule.assignments.pop()
    expect(schedule.isRoomFree('R1', 0, 1)).toBe(true)
  })
})
