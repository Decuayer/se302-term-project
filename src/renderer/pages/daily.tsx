/**
 * @file daily.tsx
 * @module renderer/pages
 *
 * Responsibility: Daily Slot Matrix view. Overall timetable with days as columns and
 * slots as rows; each cell lists the exams held in that slot.
 *
 * Owner: Utku Durmaz (Frontend - Matrix & Student) - D6-2
 * References: architecture.png (Daily Slot Matrix View), SRS FR-13
 */
import Head from 'next/head'
import { DailyScheduleView } from '../components/DailyScheduleView'
import { useLanguage } from '../components/LanguageProvider'
import { PageHeader } from '../components/PageHeader'

export default function DailyPage() {
  const { text } = useLanguage()
  // D6-2 ownership is preserved; the matrix implementation is isolated in DailyScheduleView.
  return (
    <>
      <Head>
        <title>{`${text.dailySchedule} - Exam Studio`}</title>
      </Head>
      <PageHeader title={text.dailySchedule} subtitle={text.dailySubtitle} />
      <DailyScheduleView />
    </>
  )
}
