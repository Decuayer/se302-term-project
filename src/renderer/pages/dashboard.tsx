/**
 * Dashboard for import readiness, the latest scheduling result and available views (D5-1).
 */
import Head from 'next/head'
import Link from 'next/link'
import type { ScheduleStatsDto } from '../../shared/ipcTypes'
import { useLanguage } from '../components/LanguageProvider'
import { isNavigationAvailable, NAVIGATION_ITEMS } from '../components/Layout/navigation'
import { PageHeader } from '../components/PageHeader'
import { importCategories } from '../content/messages'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { demoMessages } from '../demo/messages'
import { useAppStore } from '../store/useAppStore'
import { ExportMenuButton } from '../components/ExportMenuButton'
import { localizeBackendMessage } from '../lib/localizeError'

const stats = [
  'elapsedMs',
  'backtrackCount',
  'usedClassroomCount',
  'usedDayCount',
  'score',
] as const satisfies readonly (keyof ScheduleStatsDto)[]

export default function DashboardPage() {
  const { language, text, numbers } = useLanguage()
  const { demo } = useDemo()
  const realImportStatus = useAppStore((state) => state.importStatus)
  const realLastResult = useAppStore((state) => state.lastResult)
  const schedule = useDisplayedSchedule()
  const importStatus = demo ? demo.importStatus : realImportStatus
  const lastResult = demo ? demo.lastResult : realLastResult
  const resultMessage =
    demo && lastResult?.success === false
      ? demoMessages[language].failure
      : lastResult?.errorMessage
        ? localizeBackendMessage(lastResult.errorMessage, language)
        : null

  return (
    <div className="exam-dashboard">
      <Head>
        <title>{`${text.dashboard} - Exam Scheduler`}</title>
      </Head>
      <PageHeader title={text.dashboard} subtitle={text.dashboardSubtitle} />

      <section className="exam-glass exam-panel" aria-labelledby="import-summary">
        <div className="exam-panel-heading">
          <h2 id="import-summary">{text.importStatus}</h2>
          <Link href="/import" className="exam-primary-action">
            {text.importData}
          </Link>
        </div>
        {importStatus === null && <p className="exam-muted">{text.noImportStatus}</p>}
        <ul className="exam-import-grid">
          {importCategories.map((category) => {
            const file = importStatus?.[category]
            return (
              <li key={category} className="exam-import-card">
                <h3>{text[category]}</h3>
                <p className="exam-status" data-status={file?.status}>
                  {file ? text.status[file.status] : text.statusUnavailable}
                </p>
                {file?.status === 'accepted' && (
                  <p className="exam-muted">
                    {numbers.format(file.recordCount)} {text.records}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="exam-glass exam-panel" aria-labelledby="schedule-summary">
        <div className="exam-panel-heading">
          <h2 id="schedule-summary">{text.lastResult}</h2>
        </div>
        {lastResult ? (
          <>
            <p className="exam-status" data-status={lastResult.success ? 'accepted' : 'rejected'}>
              {lastResult.success ? text.generated : text.noValidSchedule}
            </p>
            {resultMessage && <p className="exam-muted">{resultMessage}</p>}
            {!demo && lastResult.conflictReport && (
              <div id="schedule-conflicts" className="exam-result-detail">
                <h3>{text.conflictDetails}</h3>
                <p>{lastResult.conflictReport.blockedCourseIds.join(', ')}</p>
                <ul>
                  {lastResult.conflictReport.reasons.map(({ courseId, rule, detail }, index) => (
                    <li key={index}>
                      {courseId} · {rule} · {detail}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {lastResult.relaxationsApplied.length > 0 ? (
              <div className="exam-result-detail">
                <h3>{text.adjustments}</h3>
                <ol>
                  {lastResult.relaxationsApplied.map((step, index) => (
                    <li key={index}>
                      {step.kind === 'addDay' ? text.addedDay : text.addedSlot}
                      {' · '}
                      {text.dimensions(
                        numbers.format(step.daysCount),
                        numbers.format(step.slotsPerDay),
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p className="exam-muted">{text.noAdjustments}</p>
            )}
            {lastResult.stats && (
              <dl className="exam-stat-grid">
                {stats.map((key) => {
                  const value = lastResult.stats?.[key]
                  return (
                    <div key={key}>
                      <dt>{text[key]}</dt>
                      <dd>{value == null ? text.unavailable : numbers.format(value)}</dd>
                    </div>
                  )
                })}
              </dl>
            )}
          </>
        ) : (
          <p className="exam-muted">{text.noRun}</p>
        )}
        {schedule && (
          <>
            <p className="exam-muted">
              {text.currentSchedule} · {numbers.format(schedule.assignments.length)}{' '}
              {text.assignments} ·{' '}
              {text.dimensions(
                numbers.format(schedule.daysCount),
                numbers.format(schedule.slotsPerDay),
              )}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
              <ExportMenuButton
                scope="full"
                variant="primary"
                label={language === 'tr' ? 'Tam Çizelgeyi Dışa Aktar' : 'Export Full Schedule'}
              />
              <ExportMenuButton
                scope="rosters"
                label={
                  language === 'tr' ? 'Sınıf Yoklama Listeleri' : 'Classroom Attendance Rosters'
                }
              />
              <ExportMenuButton
                scope="courses"
                label={language === 'tr' ? 'Ders Çizelgesi' : 'Courses'}
              />
              <ExportMenuButton
                scope="classrooms"
                label={language === 'tr' ? 'Sınıf Çizelgesi' : 'Classrooms'}
              />
              <ExportMenuButton
                scope="students"
                label={language === 'tr' ? 'Öğrenci Çizelgeleri' : 'Students'}
              />
            </div>
          </>
        )}
      </section>

      <section className="exam-glass exam-panel" aria-labelledby="dashboard-views">
        <div className="exam-panel-heading">
          <h2 id="dashboard-views">{text.views}</h2>
        </div>
        {!schedule && <p className="exam-muted">{text.viewsLocked}</p>}
        <ul className="exam-views">
          {NAVIGATION_ITEMS.filter((item) => item.href !== '/home').map((item) => (
            <li key={item.href}>
              {isNavigationAvailable(item, schedule, demo !== null) ? (
                <Link href={item.href} className="exam-view-link">
                  {text[item.label]}
                  <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <span className="exam-view-link" role="link" aria-disabled="true">
                  {text[item.label]}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
