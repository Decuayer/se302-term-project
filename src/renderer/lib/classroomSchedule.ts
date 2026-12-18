/**
 * @file classroomSchedule.ts
 * @module renderer/lib
 *
 * Responsibility: Pure helpers for the Classroom Schedule view (#17): resolves
 * real classroom capacities from `SchedulerRunResponse.classrooms` (or Demo Mode),
 * lists all imported classrooms including empty rooms, counts exams per room, and
 * filters day/slot cells for a selected room.
 */
import type { ClassroomDto, ExamAssignmentDto, ScheduleDto } from '../../shared/ipcTypes'

const naturalCompare = new Intl.Collator('en', { numeric: true }).compare

export function buildClassroomCapacityMap(
  realClassrooms: readonly ClassroomDto[] | undefined,
  demoCapacities?: Readonly<Record<string, number>> | null,
): Map<string, number> {
  const map = new Map<string, number>()
  if (demoCapacities) {
    for (const [id, cap] of Object.entries(demoCapacities)) {
      map.set(id, cap)
    }
    return map
  }
  for (const room of realClassrooms ?? []) {
    map.set(room.classroomId, room.capacity)
  }
  return map
}

export function listClassroomIds(
  schedule: ScheduleDto | null,
  capacityMap: ReadonlyMap<string, number>,
): string[] {
  const ids = new Set<string>()
  for (const exam of schedule?.assignments ?? []) ids.add(exam.classroomId)
  for (const id of capacityMap.keys()) ids.add(id)
  return [...ids].sort(naturalCompare)
}

export function countExamsByClassroom(schedule: ScheduleDto | null): Map<string, number> {
  const counts = new Map<string, number>()
  for (const exam of schedule?.assignments ?? []) {
    counts.set(exam.classroomId, (counts.get(exam.classroomId) ?? 0) + 1)
  }
  return counts
}

export function getClassroomSlotExams(
  cellExams: readonly ExamAssignmentDto[] | undefined,
  classroomId: string,
): ExamAssignmentDto[] {
  if (!cellExams || cellExams.length === 0) return []
  return cellExams.filter((exam) => exam.classroomId === classroomId)
}
