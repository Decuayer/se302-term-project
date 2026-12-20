/**
 * @file scheduleMapping.ts
 * @module main/ipc
 *
 * Responsibility: Maps scheduling results between the worker and the renderer:
 * rebuilds a Schedule domain object from the plain ScheduleDto that the worker returns
 * (so the export handlers, D2-5 and D2-6, can use the Schedule query methods), and adds
 * the imported classrooms and student IDs to the worker's result for the views.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 * References: SRS FR-10..FR-13 (views and export), issue #13
 */
import { ExamAssignment } from '../../core/models/ExamAssignment'
import { Schedule } from '../../core/models/Schedule'
import { TimeSlot } from '../../core/models/TimeSlot'
import type {
  ScheduleDto,
  SchedulerRunResponse,
  WorkerRunPayload,
  WorkerRunResult,
} from '../../shared/ipcTypes'

export function scheduleFromDto(dto: ScheduleDto): Schedule {
  return new Schedule(
    dto.daysCount,
    dto.slotsPerDay,
    dto.assignments.map(
      (assignment) =>
        new ExamAssignment(
          assignment.courseId,
          assignment.classroomId,
          new TimeSlot(
            assignment.timeSlot.dayIndex,
            assignment.timeSlot.slotIndex,
            assignment.timeSlot.timeLabel,
          ),
          [...assignment.studentIds],
        ),
    ),
    dto.period,
  )
}

/**
 * Completes the worker's result with the imported catalog: every classroom with its
 * capacity and every student ID, taken from the payload that was sent to the worker (built
 * from the DataStore). Rooms and students without exams are included. The arrays are fresh
 * copies, so the response shares nothing with the payload.
 */
export function toSchedulerRunResponse(
  result: WorkerRunResult,
  payload: WorkerRunPayload,
): SchedulerRunResponse {
  return {
    ...result,
    classrooms: payload.classrooms.map(({ classroomId, capacity }) => ({ classroomId, capacity })),
    studentIds: [...payload.studentIds],
  }
}
