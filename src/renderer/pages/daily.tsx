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
import { PageLayout } from '../components/ui'

export default function DailyPage() {
  const { text } = useLanguage()
  return (
    <>
      <Head>
        <title>{`${text.dailySchedule} - Exam Scheduler`}</title>
      </Head>
      <PageLayout title={text.dailySchedule} description={text.dailySubtitle}>
        <DailyScheduleView />
      </PageLayout>
    </>
  )
}
