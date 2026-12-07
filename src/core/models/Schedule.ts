/**
 * @file Schedule.ts
 * @module core/models
 *
 * Responsibility: The full set of exam assignments and the query methods that feed
 * the four result views (student, course, classroom, daily slot).
 *
 * Owner: Alp Salın (CSP Engine) - D4-2
 * Consumers: Kutluay Aydın (D5-3, D5-4), Utku Durmaz (D6-1, D6-2)
 * References: uml.png (Schedule), SRS FR-10..FR-13
 */
import { NotImplementedError } from '../../shared/errors'
import type { ScheduleDto } from '../../shared/ipcTypes'
import type { ExamAssignment } from './ExamAssignment'

export class Schedule {
  constructor(
    public readonly daysCount: number,
    public readonly slotsPerDay: number,
    public assignments: ExamAssignment[] = [],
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
   * FR-11: the exam of one course.
   * @returns the course's assignment, or undefined if the course is not scheduled
   */
  getExamsByCourse(courseId: string): ExamAssignment | undefined {
    // TODO [D4-2 | Alp Salın]: Return the assignment of courseId. If T-0 allows multi-room
    // courses, change the return type to ExamAssignment[] and update uml.png.
    throw new NotImplementedError('D4-2')
  }

  /**
   * FR-13: all exams in a given day and slot.
   */
  getExamsByDayAndSlot(day: number, slot: number): ExamAssignment[] {
    return this.assignments.filter(
      (exam) => exam.timeSlot.dayIndex === day && exam.timeSlot.slotIndex === slot,
    )
  }

  /** Converts the schedule to a plain object that can cross the IPC boundary. */
  toDto(): ScheduleDto {
    return {
      daysCount: this.daysCount,
      slotsPerDay: this.slotsPerDay,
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
