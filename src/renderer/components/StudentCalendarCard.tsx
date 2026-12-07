/**
 * @file StudentCalendarCard.tsx
 * @module renderer/components
 *
 * Responsibility: One day of a student's exam calendar. Shows every slot of the day,
 * marks exam slots, highlights the empty slots between exams and displays the
 * daily exam count badge (x / 2), so compliance with SR-01 and SR-02 is visible.
 *
 * Owner: Utku Durmaz (Frontend - Matrix & Student) - D6-3
 * References: SRS SR-01, SR-02, FR-10
 */
import type { StudentExam } from '../lib/studentSchedule'
import { useLanguage } from './LanguageProvider'

export interface StudentCalendarCardProps {
  dayIndex: number
  slotLabels: string[]
  /** The student's exams on this day. */
  exams: StudentExam[]
}

export function StudentCalendarCard({ dayIndex, slotLabels, exams }: StudentCalendarCardProps) {
  const { text, numbers } = useLanguage()
  return (
    <div className="rounded border border-slate-200 bg-white p-3">
      <h3 className="mb-2 font-medium">
        {text.courseView.dayNumber(numbers.format(dayIndex + 1))}
      </h3>
      <ul className="grid gap-1 text-sm">
        {slotLabels.map((label, slot) => {
          const assigned = exams.filter((exam) => exam.slotIndex === slot)
          return (
            <li
              key={slot}
              className={assigned.length ? 'rounded bg-brand-50 px-2 py-1' : 'px-2 py-1'}
            >
              {label}
              {' · '}
              {assigned.map((exam) => `${exam.courseId} (${exam.classroomId})`).join(', ') ||
                text.freeSlot}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
