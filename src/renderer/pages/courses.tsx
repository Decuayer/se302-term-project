/**
 * @file courses.tsx
 * @module renderer/pages
 *
 * Responsibility: Course Schedule view. Lists every course with its exam day, time,
 * classroom and student count, with a detail panel for the selected course.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-4
 * References: architecture.png (Course Schedule View), SRS FR-11
 */
import Head from 'next/head'
import { useMemo, useRef, useState } from 'react'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { useLanguage } from '../components/LanguageProvider'
import { PageHeader } from '../components/PageHeader'
import { buildCourseSchedule, type CourseScheduleRow } from '../lib/courseSchedule'
import { slotLabel } from '../lib/slotLabels'
import { useDisplayedSchedule } from '../demo/DemoProvider'

export default function CoursesPage() {
  const { language, text, numbers } = useLanguage()
  const copy = text.courseView
  const schedule = useDisplayedSchedule()
  const { rows, examsByCourse } = useMemo(() => buildCourseSchedule(schedule), [schedule])
  const courseCodes = useMemo(
    () => [...examsByCourse.keys()].sort(new Intl.Collator(language, { numeric: true }).compare),
    [examsByCourse, language],
  )
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const courseCode =
    selectedCode !== null && examsByCourse.has(selectedCode) ? selectedCode : courseCodes[0]
  const selectedExams = courseCode === undefined ? undefined : examsByCourse.get(courseCode)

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
      render: value,
      sortValue,
    })),
  ]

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
          {selectedExams ? (
            <section className="exam-panel exam-glass" aria-labelledby="course-details-heading">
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
              <div id="course-details" className="mt-2 border-t border-slate-200 pt-4">
                <h2 id="course-details-heading" ref={detailHeading} tabIndex={-1}>
                  {copy.details}
                </h2>
                <div aria-live="polite">
                  {selectedExams.map((exam, index) => (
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
                            <dd className="font-medium wrap-break-word">{value(exam)}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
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
            />
          </div>
        </div>
      )}
    </>
  )
}
