/**
 * @file scheduleMapping.ts
 * @module main/ipc
 *
 * Responsibility: Rebuilds a Schedule domain object from the plain ScheduleDto that the
 * worker returns, so the export handlers (D2-5, D2-6) can use the last generated
 * schedule with the Schedule query methods.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 * References: SRS FR-10..FR-13 (exported views)
 */
import { ExamAssignment } from '../../core/models/ExamAssignment'
import { Schedule } from '../../core/models/Schedule'
import { TimeSlot } from '../../core/models/TimeSlot'
import type { ScheduleDto } from '../../shared/ipcTypes'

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
  )
}
