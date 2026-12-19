/**
 * @file Schedule.ts
 * @module core/models
 *
 * Responsibility: The full set of exam assignments and the query methods that feed
 * the four result views (student, course, classroom, daily slot).
 *
 * Owner: Alp Salın (CSP Engine) - D4-2; Çağrı Taşöz (isRoomFree, D3-3)
 * Consumers: Kutluay Aydın (D5-3, D5-4), Utku Durmaz (D6-1, D6-2)
 * References: uml.png (Schedule), SRS FR-10..FR-13
 */
import type { ScheduleDto } from '../../shared/ipcTypes'
import type { ExamAssignment } from './ExamAssignment'

export class Schedule {
  constructor(
    public readonly daysCount: number,
    public readonly slotsPerDay: number,
    public assignments: ExamAssignment[] = [],
    public readonly period?: ScheduleDto['period'],
  ) {}

  /**
   * FR-10: all exams of one student.
   * @returns assignments whose studentIds contain studentId, ordered by day and slot
   */
  getExamsByStudent(studentId: string): ExamAssignment[] {
    return sortByTime(this.assignments.filter((exam) => exam.studentIds.includes(studentId)))
  }

  /**
   * FR-12: all exams held in one classroom.
   * @returns assignments for classroomId, ordered by day and slot
   */
  getExamsByClassroom(classroomId: string): ExamAssignment[] {
    return sortByTime(this.assignments.filter((exam) => exam.classroomId === classroomId))
  }

  /**
   * FR-11: the exam of one course. A course split across classrooms (T-0 decision D-04) has
   * one assignment per classroom, all in the same time slot.
   * @returns every part of the course's exam, or an empty array if the course is not scheduled
   */
  getExamsByCourse(courseId: string): ExamAssignment[] {
    return sortByTime(this.assignments.filter((exam) => exam.courseId === courseId))
  }

  /**
   * FR-13: all exams in a given day and slot.
   */
  getExamsByDayAndSlot(day: number, slot: number): ExamAssignment[] {
    return this.assignments.filter(
      (exam) => exam.timeSlot.dayIndex === day && exam.timeSlot.slotIndex === slot,
    )
  }

  /**
   * SR-05: whether a classroom is free in a given day and slot. Each part of a course split
   * across classrooms (T-0 decision D-04) occupies only its own classroom.
   * @returns true when no assignment uses classroomId at (day, slot)
   */
  isRoomFree(classroomId: string, day: number, slot: number): boolean {
    return !this.getExamsByDayAndSlot(day, slot).some((exam) => exam.classroomId === classroomId)
  }

  /** Converts the schedule to a plain object that can cross the IPC boundary. */
  toDto(): ScheduleDto {
    return {
      daysCount: this.daysCount,
      slotsPerDay: this.slotsPerDay,
      ...(this.period && { period: this.period }),
      assignments: this.assignments.map((exam) => ({
        courseId: exam.courseId,
        classroomId: exam.classroomId,
        timeSlot: {
          dayIndex: exam.timeSlot.dayIndex,
          slotIndex: exam.timeSlot.slotIndex,
          timeLabel: exam.timeSlot.timeLabel,
        },
        studentIds: [...exam.studentIds],
      })),
    }
  }
}

/** Copy of `exams` ordered by day, then slot; exams in the same slot keep their order. */
function sortByTime(exams: ExamAssignment[]): ExamAssignment[] {
  return [...exams].sort(
    (a, b) =>
      a.timeSlot.dayIndex - b.timeSlot.dayIndex || a.timeSlot.slotIndex - b.timeSlot.slotIndex,
  )
}
