/**
 * @file students.tsx
 * @module renderer/pages
 *
 * Responsibility: Student Schedule view. Search for a student ID and list that
 * student's exams (day, time, course, classroom), with a calendar view per day.
 *
 * Owner: Utku Durmaz (Frontend - Matrix & Student) - D6-1
 * References: architecture.png (Student Schedule View), SRS FR-10, Sec. 7
 */
import Head from 'next/head'
import { useLanguage } from '../components/LanguageProvider'
import { StudentScheduleView } from '../components/StudentScheduleView'

export default function StudentsPage() {
  const { text } = useLanguage()
  // The day calendar (D6-3) can be added separately once StudentCalendarCard is ready.
  return (
    <>
      <Head>
        <title>{`${text.studentSchedule} - Exam Studio`}</title>
      </Head>
      <StudentScheduleView />
    </>
  )
}
