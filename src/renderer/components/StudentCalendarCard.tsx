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
import { Badge } from './ui/Badge'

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
    <div className="w-full min-w-0 rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--color-primary-900)]">
          {text.courseView.dayNumber(numbers.format(dayIndex + 1))}
        </h3>
        <Badge
          variant={overLimit ? 'error' : examCount > 0 ? 'info' : 'neutral'}
          title={copy.badge(count, limit)}
          aria-label={copy.badge(count, limit)}
        >
          {count} / {limit}
        </Badge>
      </div>
      <ul className="grid gap-1.5 text-xs">
        {slotLabels.map((label, slot) => {
          const assigned = exams.filter((exam) => exam.slotIndex === slot)
          const isGap = gapSlots.includes(slot)

          let rowClass =
            'rounded-[var(--radius-control)] px-2.5 py-1.5 text-[var(--color-ink-muted)]'
          let content = text.freeSlot
          if (assigned.length > 0) {
            rowClass =
              'rounded-[var(--radius-control)] border border-[var(--color-primary-200)] bg-[var(--color-primary-50)] px-2.5 py-1.5 font-medium text-[var(--color-primary-900)]'
            content = assigned.map((exam) => `${exam.courseId} (${exam.classroomId})`).join(', ')
          } else if (isGap) {
            rowClass =
              'rounded-[var(--radius-control)] border border-dashed border-[var(--color-warning-200)] bg-[var(--color-warning-50)] px-2.5 py-1.5 text-[var(--color-warning-800)]'
            content = copy.gap
          }

          return (
            <li key={slot} className={rowClass} data-gap={isGap || undefined}>
              <span className="font-semibold tabular-nums">{label}</span> · {content}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
