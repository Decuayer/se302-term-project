/**
 * Dashboard for import readiness, the latest scheduling result and available views (D5-1).
 */
import Head from 'next/head'
import Link from 'next/link'
import type { ScheduleStatsDto } from '../../shared/ipcTypes'
import { ExportMenuButton } from '../components/ExportMenuButton'
import { useLanguage } from '../components/LanguageProvider'
import { isNavigationAvailable, NAVIGATION_ITEMS } from '../components/Layout/navigation'
import { Alert, Badge, Card, CardHeader, LinkButton, PageLayout } from '../components/ui'
import { importCategories } from '../content/messages'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { demoMessages } from '../demo/messages'
import {
  localizeBackendMessage,
  localizeIpcErrorStructured,
  localizeRuleLabel,
  stripInternalCodes,
} from '../lib/localizeError'
import { useAppStore } from '../store/useAppStore'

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
  const realLastRunError = useAppStore((state) => state.lastRunError)
  const schedule = useDisplayedSchedule()
  const importStatus = demo ? demo.importStatus : realImportStatus
  const lastResult = demo ? demo.lastResult : realLastResult
  const lastRunError = demo ? null : realLastRunError
  const localizedRunError = lastRunError
    ? localizeIpcErrorStructured(lastRunError.code, lastRunError.message, language)
    : null
  const resultMessage =
    demo && lastResult?.success === false
      ? demoMessages[language].failure
      : lastResult?.errorMessage
        ? stripInternalCodes(localizeBackendMessage(lastResult.errorMessage, language))
        : null

  return (
    <>
      <Head>
        <title>{`${text.dashboard} - Exam Scheduler`}</title>
      </Head>
      <PageLayout
        title={text.dashboard}
        description={text.dashboardSubtitle}
        actions={
          <LinkButton href="/import" variant={schedule ? 'secondary' : 'primary'} size="md">
            {text.importData}
          </LinkButton>
        }
      >
        <Card aria-labelledby="import-summary">
          <CardHeader title={text.importStatus} headingId="import-summary" />
          {importStatus === null && <p className="exam-muted">{text.noImportStatus}</p>}
          <ul className="exam-import-grid">
            {importCategories.map((category) => {
              const file = importStatus?.[category]
              return (
                <li key={category} className="exam-import-card">
                  <h3 className="text-sm font-semibold text-[var(--color-primary-900)]">
                    {text[category]}
                  </h3>
                  <div>
                    <Badge status={file?.status} dot>
                      {file ? text.status[file.status] : text.statusUnavailable}
                    </Badge>
                  </div>
                  {file?.status === 'accepted' && (
                    <p className="type-caption tabular-nums">
                      {numbers.format(file.recordCount)} {text.records}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>

        <Card aria-labelledby="schedule-summary">
          <CardHeader
            title={text.lastResult}
            headingId="schedule-summary"
            actions={
              lastResult ? (
                <Badge status={lastResult.success ? 'accepted' : 'rejected'} dot>
                  {lastResult.success ? text.generated : text.noValidSchedule}
                </Badge>
              ) : lastRunError ? (
                <Badge status={lastRunError.code === 'CANCELLED' ? 'missing' : 'rejected'} dot>
                  {lastRunError.code === 'CANCELLED' ? text.phase.cancelled : text.phase.failed}
                </Badge>
              ) : undefined
            }
          />
          {lastResult ? (
            <>
              {resultMessage && (
                <Alert
                  variant={lastResult.success ? 'info' : 'error'}
                  message={resultMessage}
                  technicalDetails={
                    !demo && lastResult.errorMessage && lastResult.errorMessage !== resultMessage
                      ? lastResult.errorMessage
                      : undefined
                  }
                  technicalDetailsLabel={text.common.technicalDetails}
                  className="shadow-none"
                />
              )}
              {!demo && lastResult.conflictReport && (
                <Alert variant="error" title={text.conflictDetails} className="shadow-none">
                  <div id="schedule-conflicts" className="exam-result-detail space-y-2">
                    <p className="text-xs font-semibold text-[var(--color-ink-primary)]">
                      {lastResult.conflictReport.blockedCourseIds.join(', ')}
                    </p>
                    <ul className="list-disc space-y-1 ps-4 text-xs text-[var(--color-ink-secondary)]">
                      {lastResult.conflictReport.reasons.map(
                        ({ courseId, rule, detail }, index) => (
                          <li key={index}>
                            <span className="font-semibold text-[var(--color-ink-primary)]">
                              {courseId}
                            </span>
                            {' · '}
                            <span className="font-medium text-[var(--color-error-700)]">
                              {localizeRuleLabel(rule, language)}
                            </span>
                            {' · '}
                            {stripInternalCodes(localizeBackendMessage(detail, language))}
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                </Alert>
              )}
              {lastResult.relaxationsApplied.length > 0 ? (
                <div className="exam-result-detail rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3.5">
                  <h3 className="text-sm font-semibold text-[var(--color-primary-900)]">
                    {text.adjustments}
                  </h3>
                  <ol className="text-[var(--color-ink-secondary)]">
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
          ) : lastRunError && localizedRunError ? (
            <Alert
              variant={lastRunError.code === 'CANCELLED' ? 'info' : 'error'}
              message={localizedRunError.summary}
              technicalDetails={localizedRunError.technicalDetails}
              technicalDetailsLabel={text.common.technicalDetails}
              className="shadow-none"
            />
          ) : (
            <p className="exam-muted">{text.noRun}</p>
          )}
          {schedule && (
            <>
              <p className="exam-muted tabular-nums">
                {text.currentSchedule} · {numbers.format(schedule.assignments.length)}{' '}
                {text.assignments} ·{' '}
                {text.dimensions(
                  numbers.format(schedule.daysCount),
                  numbers.format(schedule.slotsPerDay),
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border-subtle)] pt-3">
                <ExportMenuButton
                  scope="full"
                  variant="primary"
                  label={text.dashboardExports.full}
                />
                <ExportMenuButton scope="rosters" label={text.dashboardExports.rosters} />
                <ExportMenuButton scope="courses" label={text.dashboardExports.courses} />
                <ExportMenuButton scope="classrooms" label={text.dashboardExports.classrooms} />
                <ExportMenuButton scope="students" label={text.dashboardExports.students} />
              </div>
            </>
          )}
        </Card>

        <Card aria-labelledby="dashboard-views">
          <CardHeader title={text.views} headingId="dashboard-views" />
          {!schedule && <p className="exam-muted">{text.viewsLocked}</p>}
          <ul className="exam-views">
            {NAVIGATION_ITEMS.filter((item) => item.href !== '/home').map((item) => (
              <li key={item.href}>
                {isNavigationAvailable(item, schedule, demo !== null) ? (
                  <Link href={item.href} className="exam-view-link">
                    <span>{text[item.label]}</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                ) : (
                  <span className="exam-view-link" role="link" aria-disabled="true">
                    <span>{text[item.label]}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </PageLayout>
    </>
  )
}
