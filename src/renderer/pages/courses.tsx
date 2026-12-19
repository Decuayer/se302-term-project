import { ScheduleLookup } from '../components/ScheduleLookup'
import { emptyFilters } from '../lib/campus'
import { useCampusFilters, useCoursePrefixes } from '../components/CampusFilters'
import { scheduleDate } from '../../core/config/examPeriod'
/**
 * @file courses.tsx
 * @module renderer/pages
 *
 * Responsibility: Course Schedule view. Lists every course with its exam day, time,
 * classroom and student count, with an interactive detail panel (including classroom
 * occupancy, seated student lists, cross-links to classroom/student drawers) and scoped exports.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-4
 * References: architecture.png (Course Schedule View), SRS FR-11
 */
import Head from 'next/head'
import { useMemo, useRef, useState } from 'react'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { useEntityDetail } from '../components/EntityDetailDrawer'
import { ExportMenuButton } from '../components/ExportMenuButton'
import { useLanguage } from '../components/LanguageProvider'
import { Button, Card, CardHeader, FormField, Input, PageLayout, Select } from '../components/ui'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { buildCourseSchedule, type CourseScheduleRow } from '../lib/courseSchedule'
import { slotLabel } from '../lib/slotLabels'
import { useAppStore } from '../store/useAppStore'

const naturalCompare = new Intl.Collator('en', { numeric: true }).compare

export default function CoursesPage() {
  const { language, text, numbers } = useLanguage()
  const copy = text.courseView
  const { demo, dispatch } = useDemo()
  const view = useCampusFilters(useDisplayedSchedule())
  const { schedule } = view
  const realClassrooms = useAppStore((state) => state.lastResult?.classrooms)
  const defaultPageSize = useAppStore((state) => state.settings.system.defaultPageSize)
  const { openEntity } = useEntityDetail()
  const { rows, examsByCourse } = useMemo(() => buildCourseSchedule(schedule), [schedule])
  const courseCodes = useMemo(
    () => [...examsByCourse.keys()].sort(new Intl.Collator(language, { numeric: true }).compare),
    [examsByCourse, language],
  )
  const prefixes = useCoursePrefixes(view.source)
  const [all, setAll] = useState(false)
  const { query, prefix } = view.filters
  const visible = all || !!query.trim() || !!prefix
  const capacityMap = useMemo(() => {
    const map = new Map<string, number>()
    if (demo) {
      for (const [id, cap] of Object.entries(demo.classroomCapacities)) map.set(id, cap)
    } else {
      for (const room of realClassrooms ?? []) map.set(room.classroomId, room.capacity)
    }
    return map
  }, [demo, realClassrooms])

  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [studentQuery, setStudentQuery] = useState('')
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const courseCode = selectedCode ?? undefined
  function reset(show = false) {
    setAll(show)
    view.setFilters(emptyFilters)
    setSelectedCode(null)
    setStudentQuery('')
  }
  function choose(code: string) {
    setSelectedCode(code)
    setStudentQuery('')
    requestAnimationFrame(() => detailHeading.current?.focus())
  }
  const selectedExams = courseCode === undefined ? undefined : examsByCourse.get(courseCode)

  const selectedAssignments = useMemo(
    () => (schedule?.assignments ?? []).filter((assignment) => assignment.courseId === courseCode),
    [schedule, courseCode],
  )

  if (selectedCode !== null && !examsByCourse.has(selectedCode)) {
    setSelectedCode(null)
  }

  const fields: {
    key: string
    header: string
    align?: 'left' | 'right'
    value: (row: CourseScheduleRow) => string
    sortValue: (row: CourseScheduleRow) => string | number
  }[] = [
    {
      key: 'day',
      header: copy.day,
      value: ({ dayNumber }: CourseScheduleRow) =>
        dayNumber === null ? text.unavailable : scheduleDate(schedule, dayNumber - 1, language),
      sortValue: ({ dayNumber, slotNumber }) =>
        (dayNumber ?? Number.MAX_SAFE_INTEGER) * 100 + (slotNumber ?? 99),
    },
    {
      key: 'time',
      header: copy.time,
      value: ({ timeLabel, slotNumber }: CourseScheduleRow) =>
        slotNumber === null
          ? (timeLabel ?? text.unavailable)
          : slotLabel(slotNumber - 1, timeLabel, language),
      sortValue: ({ slotNumber }) => slotNumber ?? Number.MAX_SAFE_INTEGER,
    },
    {
      key: 'room',
      header: copy.room,
      value: ({ classroom }: CourseScheduleRow) => classroom ?? text.unavailable,
      sortValue: ({ classroom }) => classroom ?? '',
    },
    {
      key: 'students',
      header: copy.students,
      align: 'right',
      value: ({ studentCount }: CourseScheduleRow) =>
        studentCount === null ? text.unavailable : numbers.format(studentCount),
      sortValue: ({ studentCount }) => studentCount ?? -1,
    },
  ]

  const columns: DataTableColumn<CourseScheduleRow>[] = [
    {
      key: 'code',
      header: copy.code,
      sortValue: (exam) => exam.courseCode ?? '',
      render: (exam) => {
        const code = exam.courseCode
        if (code === null) return text.unavailable

        return (
          <button
            type="button"
            className="exam-text-link rounded px-1.5 py-0.5 aria-[current=true]:bg-[var(--color-accent-100)]"
            aria-controls="course-details"
            aria-current={code === courseCode ? 'true' : undefined}
            onClick={() => {
              choose(code)
            }}
          >
            {code}
          </button>
        )
      },
    },
    ...fields.map(({ key, header, align, value, sortValue }) => ({
      key,
      header,
      align,
      sortValue,
      render: (row: CourseScheduleRow) => {
        if (key === 'room' && row.classroom) {
          const roomId = row.classroom
          return (
            <button
              type="button"
              className="exam-text-link"
              onClick={() => openEntity({ kind: 'classroom', id: roomId })}
            >
              {roomId}
            </button>
          )
        }
        return value(row)
      },
    })),
  ]

  const studentNeedle = studentQuery.trim().toLowerCase()

  return (
    <>
      <Head>
        <title>{`${text.courseSchedule} - Exam Scheduler`}</title>
      </Head>
      <PageLayout title={text.courseSchedule} description={text.courseSubtitle}>
        {schedule && (
          <ScheduleLookup
            scope="courses"
            query={query}
            matches={query.trim() && !selectedCode ? courseCodes : []}
            visible={visible}
            choose={choose}
            clear={() => reset()}
            showAll={() => reset(true)}
            change={(value) => {
              reset()
              view.setFilters({ ...view.filters, query: value })
            }}
          >
            {prefixes.length > 0 && (
              <FormField
                label={text.campus.prefix}
                htmlFor="course-prefix"
                className="min-w-32 flex-1"
              >
                <Select
                  id="course-prefix"
                  data-filter="prefix"
                  value={prefix}
                  onChange={(e) => {
                    reset()
                    view.setFilters({ ...view.filters, prefix: e.target.value })
                  }}
                >
                  <option value="">{text.campus.all}</option>
                  {prefixes.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </Select>
              </FormField>
            )}
          </ScheduleLookup>
        )}
        {!schedule ? (
          demo ? (
            <EmptyState
              title={copy.noSchedule}
              message={copy.demoEmpty}
              action={
                <Button
                  variant="primary"
                  onClick={() => dispatch({ type: 'load', scenario: 'generated' })}
                >
                  {copy.loadDemo}
                </Button>
              }
            />
          ) : (
            <EmptyState title={copy.noSchedule} message={copy.importPrompt} />
          )
        ) : !visible ? null : rows.length === 0 ? (
          <Card>{text.campus.empty}</Card>
        ) : (
          <div className="grid w-full min-w-0 gap-5">
            {selectedExams && courseCode ? (
              <Card aria-labelledby="course-details-heading">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => openEntity({ kind: 'course', id: courseCode })}
                    >
                      {copy.openInspector}
                    </Button>
                    <ExportMenuButton
                      scope="course"
                      targetId={courseCode}
                      label={copy.exportCourse}
                    />
                  </div>
                </div>

                <div
                  id="course-details"
                  className="border-t border-[var(--color-border-subtle)] pt-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2
                      id="course-details-heading"
                      ref={detailHeading}
                      tabIndex={-1}
                      className="type-card-title"
                    >
                      {copy.details} · {courseCode}
                    </h2>
                    <div className="w-60">
                      <Input
                        type="search"
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.currentTarget.value)}
                        placeholder={copy.filterSeatedPlaceholder}
                        aria-label={copy.filterSeatedLabel}
                      />
                    </div>
                  </div>

                  <div aria-live="polite" className="mt-3 grid gap-3">
                    {selectedExams.map((exam, index) => {
                      const matchedAssignment = selectedAssignments[index]
                      const cap = exam.classroom ? capacityMap.get(exam.classroom) : undefined
                      const sortedStudents = matchedAssignment
                        ? [...matchedAssignment.studentIds].sort(naturalCompare)
                        : []
                      const seats = new Map(sortedStudents.map((id, i) => [id, i + 1]))
                      const shownStudents = studentNeedle
                        ? sortedStudents.filter((sid) => sid.toLowerCase().includes(studentNeedle))
                        : sortedStudents

                      return (
                        <div
                          key={exam.key}
                          className="rounded-[12px] border border-[var(--color-primary-200)] border-s-4 border-s-[var(--color-accent-500)] bg-[var(--color-primary-50)] p-4"
                        >
                          {selectedExams.length > 1 && (
                            <h3 className="mb-2 text-sm font-semibold text-[var(--color-primary-900)]">
                              {copy.examNumber(numbers.format(index + 1))}
                            </h3>
                          )}
                          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                            <div>
                              <dt className="type-caption">{copy.code}</dt>
                              <dd className="mt-0.5 text-sm font-semibold text-[var(--color-primary-900)] wrap-break-word">
                                {exam.courseCode}
                              </dd>
                            </div>
                            {fields.map(({ key, header, value }) => (
                              <div key={key}>
                                <dt className="type-caption">{header}</dt>
                                <dd className="mt-0.5 text-sm font-medium text-[var(--color-ink-primary)] wrap-break-word tabular-nums">
                                  {key === 'room' && exam.classroom ? (
                                    <button
                                      type="button"
                                      className="exam-text-link"
                                      onClick={() =>
                                        openEntity({ kind: 'classroom', id: exam.classroom! })
                                      }
                                    >
                                      {exam.classroom}
                                    </button>
                                  ) : key === 'students' &&
                                    cap !== undefined &&
                                    exam.studentCount !== null ? (
                                    `${numbers.format(exam.studentCount)} / ${numbers.format(cap)}`
                                  ) : (
                                    value(exam)
                                  )}
                                </dd>
                              </div>
                            ))}
                          </dl>

                          {sortedStudents.length > 0 && (
                            <div className="mt-3 border-t border-[var(--color-primary-200)] pt-3">
                              <p className="type-caption mb-2 font-semibold text-[var(--color-primary-900)]">
                                {copy.seatedStudents(
                                  exam.classroom ?? '',
                                  numbers.format(shownStudents.length),
                                  numbers.format(sortedStudents.length),
                                )}
                              </p>
                              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto py-1 pe-1">
                                {shownStudents.map((sid) => {
                                  const seat = seats.get(sid)
                                  return (
                                    <button
                                      key={sid}
                                      type="button"
                                      onClick={() => openEntity({ kind: 'student', id: sid })}
                                      className="rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1 text-xs font-medium text-[var(--color-primary-900)] transition-colors hover:border-[var(--color-accent-500)] hover:bg-[var(--color-accent-50)]"
                                    >
                                      <span className="me-1 font-mono text-[11px] text-[var(--color-ink-muted)]">
                                        #{seat}
                                      </span>
                                      {sid}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </Card>
            ) : null}

            <Card>
              <CardHeader title={all ? copy.allCourses : text.dataEditor.tabs.courses} />
              <DataTable
                columns={columns}
                rows={rows}
                getRowKey={({ key }) => String(key)}

                pageSize={defaultPageSize > 0 ? defaultPageSize : 25}
                ariaLabel={text.courseSchedule}
              />
            </Card>
          </div>
        )}
      </PageLayout>
    </>
  )
}
