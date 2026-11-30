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
  studentCountLabel?: string
  onSelect?(courseId: string): void
}

export function SlotCard({ assignment, studentCountLabel }: SlotCardProps) {
  // D6-2 can extend onSelect with course details without changing the compact matrix content.
  const countLabel = studentCountLabel ?? `${assignment.studentIds.length} students`

  return (
    <article
      data-exam-slot-card
      tabIndex={0}
      title={`${assignment.courseId} · ${assignment.classroomId} · ${countLabel}`}
      aria-label={`${assignment.courseId}, ${assignment.classroomId}, ${countLabel}`}
    >
      <p data-slot-course title={assignment.courseId}>
        {assignment.courseId}
      </p>
      <p data-slot-room>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 14V3.5L8 2l5 1.5V14M1.5 14h13M6 6h.01M10 6h.01M6 9h.01M10 9h.01M7 14v-2h2v2" />
        </svg>
        <span title={assignment.classroomId}>{assignment.classroomId}</span>
      </p>
      <p data-slot-count>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="5" r="2.5" />
          <path d="M3.5 14v-1.5a4.5 4.5 0 0 1 9 0V14" />
        </svg>
        {countLabel}
      </p>
    </article>
  )
}
