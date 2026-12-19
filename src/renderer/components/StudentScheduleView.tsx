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
import { Badge, Button, Card, CardHeader, FormField, Input } from './ui'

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
  const [active, setActive] = useState(-1)
  const [open, setOpen] = useState(false)
  const matches = query.trim() && !selectedId ? filterStudentIds(ids, query.trim()).slice(0, 6) : []
  if (!ids.length) return <Card>{copy.noStudents}</Card>
  const choose = (id: string) => {
    setRequestedId(id || null)
    setQuery(id)
    setOpen(false)
    setActive(-1)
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
      <Card aria-label={copy.studentId} data-tour="student-view" className="print:hidden">
        <FormField label={copy.search} htmlFor="student-search">
          <div className="relative max-w-xl">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="M15 15l6 6" />
            </svg>
            <Input
              id="student-search"
              autoComplete="off"
              style={{ paddingInline: '40px' }}
              role="combobox"
              aria-autocomplete="list"
              aria-controls="student-options"
              aria-expanded={open && matches.length > 0}
              aria-activedescendant={open && active >= 0 ? 'student-' + active : undefined}
              value={query}
              onFocus={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onChange={(e) => {
                setQuery(e.target.value)
                setRequestedId(null)
                setActive(-1)
                setOpen(true)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setOpen(false)
                  setActive(-1)
                }
                if (!matches.length) return
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  setOpen(true)
                  setActive(
                    e.key === 'ArrowDown'
                      ? (active + 1) % matches.length
                      : active <= 0
                        ? matches.length - 1
                        : active - 1,
                  )
                }
                if (e.key === 'Enter') {
                  const id =
                    open && active >= 0 ? matches[active] : ids.find((id) => id === query.trim())
                  if (id) choose(id)
                }
              }}
            />
            {query && (
              <button
                type="button"
                aria-label={text.calendar.clear}
                className="absolute right-2 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full text-lg hover:bg-slate-100"
                onClick={() => {
                  choose('')
                  document.getElementById('student-search')?.focus()
                }}
              >
                ×
              </button>
            )}
            {open && matches.length > 0 && (
              <ul
                role="listbox"
                id="student-options"
                className="absolute z-20 mt-1 w-full rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
              >
                {matches.map((id, i) => (
                  <li
                    key={id}
                    id={'student-' + i}
                    role="option"
                    aria-selected={active === i}
                    className="cursor-pointer rounded-lg px-3 py-2 text-sm hover:bg-slate-100 aria-selected:bg-orange-100"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(id)}
                  >
                    {id}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {query.trim() && !selectedId && !matches.length && (
            <p role="status" className="type-caption">
              {copy.noMatches}
            </p>
          )}
        </FormField>
      </Card>

      <Card aria-labelledby="student-summary-title">
        <CardHeader
          title={copy.summary}
          headingId="student-summary-title"
          actions={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <Button
                variant="secondary"
                disabled={!selectedId}
                onClick={() => openEntity({ kind: 'student', id: selectedId })}
              >
                {copy.inspectStudent}
              </Button>
              <ExportMenuButton
                scope="student"
                targetId={selectedId || undefined}
                label={copy.exportStudent}
              />
              <ExportMenuButton scope="students" label={copy.exportAllStudents} />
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
        {!selectedId ? (
          <p className="exam-muted">{copy.choose}</p>
        ) : (
          <>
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
          </>
        )}
      </Card>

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
    </div>
  )
}
