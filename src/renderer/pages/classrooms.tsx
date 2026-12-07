/**
 * @file classrooms.tsx
 * @module renderer/pages
 *
 * Responsibility: Classroom Schedule view. For the selected classroom, shows a
 * day x slot matrix of the exams held there with occupancy versus capacity.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-3
 * References: architecture.png (Classroom Schedule View), SRS FR-12
 */
import Head from 'next/head'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import type { ScheduleDto } from '../../shared/ipcTypes'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { useLanguage } from '../components/LanguageProvider'
import { PageHeader } from '../components/PageHeader'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { dailyCellKey, indexDailySchedule, type DailySlotRow } from '../lib/dailySchedule'

export default function ClassroomsPage() {
  const { text, numbers } = useLanguage()
  const copy = text.classroomView
  const { demo } = useDemo()
  const schedule = useDisplayedSchedule()
  const [selectedClassroomId, setSelectedClassroomId] = useState<string | null>(null)
  const classroomIds = new Set(schedule?.assignments.map((exam) => exam.classroomId))
  const firstClassroomId = classroomIds.values().next().value ?? null
  const classroomId =
    selectedClassroomId !== null && classroomIds.has(selectedClassroomId)
      ? selectedClassroomId
      : firstClassroomId

  const capacity = classroomId === null ? undefined : demo?.classroomCapacities[classroomId]

  return (
    <>
      <Head>
        <title>{`${copy.title} - Exam Studio`}</title>
      </Head>
      <PageHeader title={copy.title} subtitle={copy.subtitle} />
      {!schedule ? (
        <section className="rounded-md border border-slate-200 bg-white p-4">
          <h2 className="font-medium">{text.courseView.noSchedule}</h2>
          <p className="mt-1 text-sm text-slate-600">{copy.importPrompt}</p>
          <Link
            href="/import"
            className="mt-3 inline-block rounded-sm text-sm font-medium text-brand-700 underline underline-offset-4"
          >
            {text.importData}
          </Link>
        </section>
      ) : classroomId === null ? (
        <p className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-600">
          {copy.noExams}
        </p>
      ) : (
        <section className="min-w-0" aria-label={copy.timetable}>
          <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3">
            <div>
              <label htmlFor="classroom" className="mb-1 block text-sm font-medium">
                {text.courseView.room}
              </label>
              <select
                id="classroom"
                aria-describedby="classroom-capacity"
                value={classroomId}
                onChange={(event) => setSelectedClassroomId(event.currentTarget.value)}
                className="min-w-56 rounded-md border border-slate-500 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              >
                {Array.from(classroomIds, (id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </div>
            <p id="classroom-capacity" className="pb-2 text-sm text-slate-600">
              {capacity === undefined ? copy.noCapacity : copy.capacity(numbers.format(capacity))}
            </p>
          </div>
          <ClassroomMatrix schedule={schedule} classroomId={classroomId} capacity={capacity} />
        </section>
      )}
    </>
  )
}

function ClassroomMatrix({
  schedule,
  classroomId,
  capacity,
}: {
  schedule: ScheduleDto
  classroomId: string
  capacity: number | undefined
}) {
  const { text, numbers } = useLanguage()
  const copy = text.classroomView
  const { rows, assignmentsByCell } = useMemo(() => indexDailySchedule(schedule), [schedule])
  const columns: DataTableColumn<DailySlotRow>[] = [
    {
      key: 'time-slot',
      header: text.courseView.time,
      render: ({ timeLabel, slotIndex }) => (
        <span className="font-medium whitespace-nowrap">
          {timeLabel ?? text.courseView.slotNumber(numbers.format(slotIndex + 1))}
        </span>
      ),
    },
    ...Array.from({ length: schedule.daysCount }, (_, dayIndex): DataTableColumn<DailySlotRow> => ({
      key: `day-${dayIndex}`,
      header: text.courseView.dayNumber(numbers.format(dayIndex + 1)),
      render: ({ slotIndex }) => {
        const exams =
          assignmentsByCell
            .get(dailyCellKey(dayIndex, slotIndex))
            ?.filter((exam) => exam.classroomId === classroomId) ?? []
        return exams.length > 0 ? (
          <ul className="space-y-1">
            {exams.map((exam, index) => (
              <li key={`${exam.courseId}-${index}`} className="rounded-md bg-brand-50 px-2 py-1.5">
                <p className="font-semibold text-brand-700">{exam.courseId}</p>
                <p className="text-slate-700">
                  {capacity === undefined
                    ? copy.studentCount(numbers.format(exam.studentIds.length))
                    : copy.occupancy(
                        numbers.format(exam.studentIds.length),
                        numbers.format(capacity),
                      )}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-slate-600">{text.freeSlot}</span>
        )
      },
    })),
  ]

  return (
    <div
      className="overflow-x-auto rounded-md border border-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 [&_td]:min-w-28 [&_td]:align-top [&_th]:bg-brand-50 [&_th]:whitespace-nowrap [&_th]:text-brand-700"
      tabIndex={0}
      role="region"
      aria-label={`${copy.timetable} · ${classroomId}`}
    >
      <DataTable columns={columns} rows={rows} getRowKey={(row) => String(row.slotIndex)} />
    </div>
  )
}
