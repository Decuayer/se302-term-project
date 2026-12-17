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
import { PageHeader } from '../components/PageHeader'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { buildCourseSchedule, type CourseScheduleRow } from '../lib/courseSchedule'
import { slotLabel } from '../lib/slotLabels'
import { useAppStore } from '../store/useAppStore'

const naturalCompare = new Intl.Collator('en', { numeric: true }).compare

export default function CoursesPage() {
  const { language, text, numbers } = useLanguage()
  const copy = text.courseView
  const { demo } = useDemo()
  const schedule = useDisplayedSchedule()
  const realClassrooms = useAppStore((state) => state.lastResult?.classrooms)
  const defaultPageSize = useAppStore((state) => state.settings.system.defaultPageSize)
  const { openEntity } = useEntityDetail()
  const { rows, examsByCourse } = useMemo(() => buildCourseSchedule(schedule), [schedule])
  const courseCodes = useMemo(
    () => [...examsByCourse.keys()].sort(new Intl.Collator(language, { numeric: true }).compare),
    [examsByCourse, language],
  )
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
  const courseCode =
    selectedCode !== null && examsByCourse.has(selectedCode) ? selectedCode : courseCodes[0]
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
    value: (row: CourseScheduleRow) => string
    sortValue: (row: CourseScheduleRow) => string | number
  }[] = [
    {
      key: 'day',
      header: copy.day,
      value: ({ dayNumber }: CourseScheduleRow) =>
        dayNumber === null ? text.unavailable : copy.dayNumber(numbers.format(dayNumber)),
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
            className="exam-text-link min-h-9 rounded px-2 aria-[current=true]:bg-orange-50"
            aria-controls="course-details"
            aria-current={code === courseCode ? 'true' : undefined}
            onClick={() => {
              setSelectedCode(code)
              detailHeading.current?.focus()
            }}
          >
            {code}
          </button>
        )
      },
    },
    ...fields.map(({ key, header, value, sortValue }) => ({
      key,
      header,
      sortValue,
      render: (row: CourseScheduleRow) => {
        if (key === 'room' && row.classroom) {
          const roomId = row.classroom
          return (
            <button
              type="button"
              className="font-medium text-[var(--exam-navy)] underline underline-offset-2 hover:text-[var(--exam-orange)]"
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
      <PageHeader title={text.courseSchedule} subtitle={text.courseSubtitle} />
      {!schedule ? (
        <EmptyState title={copy.noSchedule} message={copy.importPrompt} />
      ) : rows.length === 0 ? (
        <p className="exam-panel exam-glass">{copy.noExams}</p>
      ) : (
        <div className="grid min-w-0 gap-4">
          {selectedExams && courseCode ? (
            <section className="exam-panel exam-glass" aria-labelledby="course-details-heading">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="max-w-72">
                  <label htmlFor="course-select" className="mb-1 block font-medium">
                    {copy.selectCourse}
                  </label>
                  <select
                    id="course-select"
                    aria-controls="course-details"
                    className="min-h-11 w-full rounded-md border border-slate-500 bg-white px-3 py-2"
                    value={courseCode}
                    onChange={(event) => setSelectedCode(event.currentTarget.value)}
                  >
                    {courseCodes.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="exam-secondary-action"
                    onClick={() => openEntity({ kind: 'course', id: courseCode })}
                  >
                    {language === 'tr' ? 'Detay Panelinde Aç' : 'Open Full Inspector'}
                  </button>
                  <ExportMenuButton
                    scope="course"
                    targetId={courseCode}
                    label={language === 'tr' ? 'Bu Dersi Aktar' : 'Export Course'}
                  />
                  <ExportMenuButton
                    scope="courses"
                    label={language === 'tr' ? 'Tüm Dersleri Aktar' : 'Export All Courses'}
                  />
                </div>
              </div>

              <div id="course-details" className="mt-2 border-t border-slate-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="course-details-heading" ref={detailHeading} tabIndex={-1}>
                    {copy.details}
                  </h2>
                  <input
                    type="search"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.currentTarget.value)}
                    placeholder={
                      language === 'tr' ? 'Sınava giren öğrenci ara…' : 'Filter seated students…'
                    }
                    className="w-56 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>

                <div aria-live="polite">
                  {selectedExams.map((exam, index) => {
                    const matchedAssignment = selectedAssignments[index]
                    const cap = exam.classroom ? capacityMap.get(exam.classroom) : undefined
                    const sortedStudents = matchedAssignment
                      ? [...matchedAssignment.studentIds].sort(naturalCompare)
                      : []
                    const shownStudents = studentNeedle
                      ? sortedStudents.filter((sid) => sid.toLowerCase().includes(studentNeedle))
                      : sortedStudents

                    return (
                      <div
                        key={exam.key}
                        className="mt-3 rounded-md border-s-2 border-[var(--exam-orange)] bg-brand-50 p-3"
                      >
                        {selectedExams.length > 1 && (
                          <h3>{copy.examNumber(numbers.format(index + 1))}</h3>
                        )}
                        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                          <div>
                            <dt className="text-sm text-slate-600">{copy.code}</dt>
                            <dd className="font-semibold wrap-break-word">{exam.courseCode}</dd>
                          </div>
                          {fields.map(({ key, header, value }) => (
                            <div key={key}>
                              <dt className="text-sm text-slate-600">{header}</dt>
                              <dd className="font-medium wrap-break-word">
                                {key === 'room' && exam.classroom ? (
                                  <button
                                    type="button"
                                    className="text-[var(--exam-navy)] underline underline-offset-2 hover:text-[var(--exam-orange)]"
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
                          <div className="mt-3 border-t border-slate-200/80 pt-2.5">
                            <p className="mb-1.5 text-xs font-semibold text-slate-700">
                              {language === 'tr'
                                ? `Bu sınıftaki öğrenciler (${numbers.format(shownStudents.length)} / ${numbers.format(sortedStudents.length)})`
                                : `Seated students in ${exam.classroom ?? ''} (${numbers.format(shownStudents.length)} of ${numbers.format(sortedStudents.length)})`}
                            </p>
                            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                              {shownStudents.map((sid) => {
                                const seat = sortedStudents.indexOf(sid) + 1
                                return (
                                  <button
                                    key={sid}
                                    type="button"
                                    onClick={() => openEntity({ kind: 'student', id: sid })}
                                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-[var(--exam-navy)] hover:border-[var(--exam-orange)] hover:bg-orange-50"
                                  >
                                    <span className="me-1 font-mono text-[10px] text-slate-400">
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
            </section>
          ) : (
            <p className="exam-panel exam-glass">{copy.noCourseCodes}</p>
          )}
          <div
            className="overflow-x-auto rounded-lg border border-slate-200 [&_table]:min-w-[36rem] [&_table]:text-base [&_th]:bg-brand-50 [&_th]:whitespace-nowrap [&_th]:text-[var(--exam-navy)]"
            role="region"
            aria-label={text.courseSchedule}
            tabIndex={0}
          >
            <DataTable
              columns={columns}
              rows={rows}
              getRowKey={({ key }) => String(key)}
              searchPlaceholder={copy.searchPlaceholder}
              pageSize={defaultPageSize > 0 ? defaultPageSize : undefined}
            />
          </div>
        </div>
      )}
    </>
  )
}
