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
import { MAX_EXAMS_PER_DAY, summarizeDay, type StudentExam } from '../lib/studentSchedule'
import { useLanguage } from './LanguageProvider'

const messages = {
  en: {
    gap: 'Gap between exams',
    badge: (count: string, limit: string) => `${count} of ${limit} exams allowed on this day`,
  },
  tr: {
    gap: 'Sınavlar arası boşluk',
    badge: (count: string, limit: string) => `Bu gün ${count} sınav var, en fazla ${limit}`,
  },
}

export interface StudentCalendarCardProps {
  dayIndex: number
  slotLabels: string[]
  /** The student's exams on this day. */
  exams: StudentExam[]
}

export function StudentCalendarCard({ dayIndex, slotLabels, exams }: StudentCalendarCardProps) {
  const { language, text, numbers } = useLanguage()
  const copy = messages[language]
  const { examCount, overLimit, gapSlots } = summarizeDay(exams)
  const count = numbers.format(examCount)
  const limit = numbers.format(MAX_EXAMS_PER_DAY)

  return (
    <div className="rounded border border-slate-200 bg-white p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-medium">{text.courseView.dayNumber(numbers.format(dayIndex + 1))}</h3>
        <span
          className={`rounded px-2 py-0.5 text-xs font-semibold ${
            overLimit ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700'
          }`}
          title={copy.badge(count, limit)}
          aria-label={copy.badge(count, limit)}
        >
          {count} / {limit}
        </span>
      </div>
      <ul className="grid gap-1 text-sm">
        {slotLabels.map((label, slot) => {
          const assigned = exams.filter((exam) => exam.slotIndex === slot)
          const isGap = gapSlots.includes(slot)

          let rowClass = 'px-2 py-1'
          let content = text.freeSlot
          if (assigned.length > 0) {
            rowClass = 'rounded bg-brand-50 px-2 py-1'
            content = assigned.map((exam) => `${exam.courseId} (${exam.classroomId})`).join(', ')
          } else if (isGap) {
            rowClass = 'rounded border border-dashed border-amber-400 bg-amber-50 px-2 py-1'
            content = copy.gap
          }

          return (
            <li key={slot} className={rowClass} data-gap={isGap || undefined}>
              {label} · {content}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
