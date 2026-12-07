/**
 * @file ExamAssignment.ts
 * @module core/models
 *
 * Responsibility: The placement of one course exam into a classroom and time slot.
 *
 * Owner: Alp Salın (CSP Engine) - D4-2
 * References: uml.png (ExamAssignment), SRS FR-11, SR-03
 */
import type { TimeSlot } from './TimeSlot'

export class ExamAssignment {
  constructor(
    public readonly courseId: string,
    /**
     * One classroom per assignment. A course split across rooms (T-0 decision D-04) is stored
     * as one ExamAssignment per room in the same time slot, each with its own students.
     */
    public readonly classroomId: string,
    public readonly timeSlot: TimeSlot,
    /** Students sitting this exam (copied from Course.enrolledStudentIds). */
    public readonly studentIds: string[],
  ) {}
}
