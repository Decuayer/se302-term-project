import type { StudentExam } from '../lib/studentSchedule'
import { useLanguage } from './LanguageProvider'
import { slotLabel } from '../lib/slotLabels'

export function StudentCalendarCard({ date, exams }: { date: string; exams: StudentExam[] }) {
  const { language, text } = useLanguage()
  const [day, weekday] = date.split(', ')
  return (
    <article className="exam-day">
      <h3>{day}</h3>
      <p className="type-small">{weekday}</p>
      <ul>
        {exams.map((exam) => (
          <li key={exam.key}>
            <strong>
              {exam.slotIndex === null
                ? exam.timeLabel || text.unavailable
                : slotLabel(exam.slotIndex, exam.timeLabel, language)}
            </strong>
            <span>
              {exam.courseId} · {exam.classroomId}
            </span>
          </li>
        ))}
      </ul>
    </article>
  )
}
