/**
 * @file SlotCard.tsx
 * @module renderer/components
 *
 * Responsibility: Compact card for one exam inside a day/slot cell of the daily
 * matrix (course code, classroom, student count).
 *
 * Owner: Utku Durmaz (Frontend - Matrix & Student) - D6-2
 * References: SRS FR-13
 */
import type { ExamAssignmentDto } from '../../shared/ipcTypes'

export interface SlotCardProps {
  assignment: ExamAssignmentDto
  onSelect?(courseId: string): void
}

export function SlotCard({ assignment, onSelect }: SlotCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect?.(assignment.courseId)}
      className="mb-1 block w-full border p-1"
    >
      <strong>{assignment.courseId}</strong>
      <br />
      {assignment.classroomId} · {assignment.studentIds.length} students
    </button>
  )
}
