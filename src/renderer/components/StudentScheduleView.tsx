import { ScheduleLookup } from './ScheduleLookup'
import { scheduleDate } from '../../core/config/examPeriod'
import { PrinterIcon } from './PrinterIcon'
import { useMemo, useState } from 'react'
import type { ScheduleDto } from '../../shared/ipcTypes'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { indexDailySchedule } from '../lib/dailySchedule'
import { slotLabel } from '../lib/slotLabels'
import {
  filterStudentIds,
  indexStudentExams,
  listStudentIds,
  summarizeStudentExams,
  type StudentExam,
} from '../lib/studentSchedule'
import { useAppStore } from '../store/useAppStore'
import styles from '../styles/studentSchedule.module.css'
import { DataTable, type DataTableColumn } from './DataTable'
import { EmptyState } from './EmptyState'
import { useEntityDetail } from './EntityDetailDrawer'
import { ExportMenuButton } from './ExportMenuButton'
import { useLanguage } from './LanguageProvider'
import { PageHeader } from './PageHeader'
import { StudentCalendarCard } from './StudentCalendarCard'
import { Badge, Button, Card, CardHeader } from './ui'

export function StudentScheduleView() {
  const { text } = useLanguage()
  const { demo, dispatch } = useDemo()
  const schedule = useDisplayedSchedule()
  const realStudentIds = useAppStore((state) => state.lastResult?.studentIds)
  const studentIds = (demo ? demo.lastResult?.studentIds : realStudentIds) ?? []
  const copy = text.studentView

  return (
    <div className={styles.page}>
      <PageHeader title={text.studentSchedule} subtitle={text.studentSubtitle} />
      {demo && (
        <p className="hidden font-bold print:mb-3 print:block" lang="en">
          DEMO DATA
        </p>
      )}
      {schedule ? (
        <StudentTimetable
          schedule={schedule}
          studentIds={studentIds}
          key={demo ? 'demo' : 'real'}
        />
      ) : (
        <EmptyState
          title={copy.noSchedule}
          message={demo ? copy.demoEmpty : copy.realEmpty}
          action={
            demo ? (
              <Button
                variant="primary"
                className="justify-self-start"
                onClick={() => dispatch({ type: 'load', scenario: 'generated' })}
              >
                {copy.loadDemo}
              </Button>
            ) : undefined
          }
        />
      )}
    </div>
  )
}

function StudentTimetable({
  schedule,
  studentIds,
}: {
  schedule: ScheduleDto
  studentIds: readonly string[]
}) {
  const { language, numbers, text } = useLanguage()
  const { openEntity } = useEntityDetail()
  const copy = text.studentView
  const { courseView } = text
  const byStudent = useMemo(() => indexStudentExams(schedule), [schedule])
  const slots = useMemo(() => indexDailySchedule(schedule).rows, [schedule])
  const ids = useMemo(
    () =>
      listStudentIds(studentIds, byStudent, new Intl.Collator(language, { numeric: true }).compare),
    [studentIds, byStudent, language],
  )
  const [query, setQuery] = useState('')
  const [requestedId, setRequestedId] = useState<string | null>(null)

  const selectedId = requestedId && ids.includes(requestedId) ? requestedId : ''
  const [all, setAll] = useState(false)
  const pageSize = useAppStore((s) => s.settings.system.defaultPageSize)
  const matches = query.trim() && !selectedId ? filterStudentIds(ids, query.trim()) : []
  if (!ids.length) return <Card>{copy.noStudents}</Card>
  const choose = (id: string) => {
    setRequestedId(id || null)
    setQuery(id)
    requestAnimationFrame(() =>
      document.getElementById('student-summary-title')?.scrollIntoView({ block: 'nearest' }),
    )
  }
  const { rows, dayCount, incompleteDays, incompleteTiming, issues } = summarizeStudentExams(
    byStudent.get(selectedId) ?? [],
  )
  const formatDay = (index: number) => scheduleDate(schedule, index, language)
  const columns: DataTableColumn<StudentExam>[] = [
    {
      key: 'course',
      header: courseView.code,
      render: (row) =>
        row.courseId ? (
          <button
            type="button"
            className="exam-text-link"
            onClick={() => openEntity({ kind: 'course', id: row.courseId })}
          >
            {row.courseId}
          </button>
        ) : (
          <span className="font-medium">{text.unavailable}</span>
        ),
      sortValue: (row) => row.courseId,
    },
    {
      key: 'day',
      header: courseView.day,
      render: (row) => (row.dayIndex === null ? text.unavailable : formatDay(row.dayIndex)),
      sortValue: (row) => (row.dayIndex ?? Number.MAX_SAFE_INTEGER) * 100 + (row.slotIndex ?? 99),
    },
    {
      key: 'time',
      header: courseView.time,
      render: (row) =>
        row.slotIndex === null
          ? row.timeLabel || text.unavailable
          : slotLabel(row.slotIndex, row.timeLabel, language),
      sortValue: (row) => row.slotIndex ?? Number.MAX_SAFE_INTEGER,
    },
    {
      key: 'room',
      header: courseView.room,
      render: (row) =>
        row.classroomId ? (
          <button
            type="button"
            className="exam-text-link"
            onClick={() => openEntity({ kind: 'classroom', id: row.classroomId })}
          >
            {row.classroomId}
          </button>
        ) : (
          text.unavailable
        ),
      sortValue: (row) => row.classroomId,
    },
  ]

  return (
    <div className="grid w-full min-w-0 gap-5">
      <ScheduleLookup
        scope="students"
        query={query}
        matches={matches}
        choose={choose}
        visible={all || !!selectedId}
        change={(v) => {
          setRequestedId(null)
          setQuery(v)
          setAll(false)
        }}
        clear={() => {
          setRequestedId(null)
          setQuery('')
          setAll(false)
        }}
        showAll={() => {
          setRequestedId(null)
          setQuery('')
          setAll(true)
        }}
      />
      {query.trim() && !selectedId && !matches.length && (
        <Card role="status">{copy.noMatches}</Card>
      )}
      {selectedId && (
        <Card aria-labelledby="student-summary-title">
          <CardHeader
            title={copy.summary}
            headingId="student-summary-title"
            actions={
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <Button
                  variant="secondary"
                  onClick={() => openEntity({ kind: 'student', id: selectedId })}
                >
                  {copy.inspectStudent}
                </Button>
                <ExportMenuButton
                  scope="student"
                  targetId={selectedId || undefined}
                  label={copy.exportStudent}
                />

                <Button
                  variant="secondary"
                  disabled={!rows.length}
                  aria-label={copy.print}
                  title={copy.print}
                  onClick={() => window.print()}
                >
                  <PrinterIcon />
                </Button>
              </div>
            }
          />
          <div
            aria-live="polite"
            className="rounded-[12px] border border-[var(--color-primary-200)] border-s-4 border-s-[var(--color-accent-500)] bg-[var(--color-primary-50)] p-4"
          >
            <dl className="grid grid-cols-2 gap-4 text-sm text-[var(--color-primary-900)] lg:grid-cols-4">
              <div className="space-y-0.5">
                <dt className="type-caption">{copy.studentId}</dt>
                <dd className="font-semibold">{selectedId}</dd>
              </div>
              <div className="space-y-0.5">
                <dt className="type-caption">{copy.exams}</dt>
                <dd className="font-semibold tabular-nums">{numbers.format(rows.length)}</dd>
              </div>
              <div className="space-y-0.5">
                <dt className="type-caption">{incompleteDays ? copy.knownDays : copy.days}</dt>
                <dd className="font-semibold tabular-nums">{numbers.format(dayCount)}</dd>
              </div>
              <div>
                <dt className="type-caption">{copy.checks}</dt>
                <dd className="mt-1">
                  {issues.length > 0 ? (
                    <Badge variant="error">{copy.flagged(numbers.format(issues.length))}</Badge>
                  ) : incompleteTiming ? (
                    <Badge variant="warning">{text.unavailable}</Badge>
                  ) : (
                    <Badge variant="success">{copy.noIssues}</Badge>
                  )}
                </dd>
              </div>
            </dl>
            {issues.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 ps-5 text-sm text-[var(--color-error-700)]">
                {issues.map(({ type, dayIndex }) => (
                  <li key={`${dayIndex}-${type}`}>
                    {formatDay(dayIndex)} · {copy.issues[type]}
                  </li>
                ))}
              </ul>
            )}
            {rows.length === 0 && (
              <p className="mt-2 text-sm font-medium text-[var(--color-ink-primary)]">
                {copy.noExams}
              </p>
            )}
            {incompleteTiming && <p className="exam-muted mt-2">{copy.incomplete}</p>}
          </div>
          <p className="type-caption">{copy.checksHint}</p>
        </Card>
      )}{' '}
      {selectedId && (
        <>
          <Card aria-labelledby="student-timetable-title">
            <CardHeader title={copy.timetable} headingId="student-timetable-title" />
            <div
              id="student-timetable"
              className={styles.tableRegion}
              role="region"
              aria-labelledby="student-timetable-title"
              tabIndex={0}
            >
              <DataTable
                columns={columns}
                rows={rows}
                getRowKey={(row) => row.key}
                emptyMessage={copy.noExams}
              />
            </div>
          </Card>

          <Card className="print:hidden">
            <CardHeader title={copy.calendar} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: schedule.daysCount }, (_, dayIndex) => (
                <StudentCalendarCard
                  key={dayIndex}
                  date={formatDay(dayIndex)}
                  slotLabels={slots.map(({ slotIndex, timeLabel }) =>
                    slotLabel(slotIndex, timeLabel, language),
                  )}
                  exams={rows.filter((exam) => exam.dayIndex === dayIndex)}
                />
              ))}
            </div>
          </Card>
        </>
      )}
      {all && (
        <Card className="print:hidden">
          <DataTable
            rows={ids}
            pageSize={pageSize || 25}
            ariaLabel={text.dataEditor.tabs.students}
            getRowKey={(id) => id}
            columns={[
              {
                key: 'id',
                header: copy.studentId,
                sortValue: (id) => id,
                render: (id) => (
                  <button
                    type="button"
                    className="exam-text-link rounded px-1.5 py-0.5 aria-[current=true]:bg-[var(--color-accent-100)]"
                    aria-current={id === selectedId ? 'true' : undefined}
                    onClick={() => choose(id)}
                  >
                    {id}
                  </button>
                ),
              },
              {
                key: 'exams',
                header: copy.exams,
                align: 'right',
                sortValue: (id) => byStudent.get(id)?.length ?? 0,
                render: (id) => numbers.format(byStudent.get(id)?.length ?? 0),
              },
            ]}
          />
        </Card>
      )}
    </div>
  )
}
