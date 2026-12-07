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
import { useState } from 'react'
import type { ExamAssignmentDto, ScheduleDto } from '../../shared/ipcTypes'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { PageHeader } from '../components/PageHeader'
import { useDisplayedSchedule } from '../demo/DemoProvider'

interface SlotRow {
  slotIndex: number
  label: string
}

export default function ClassroomsPage() {
  const schedule = useDisplayedSchedule()
  const [selectedClassroomId, setSelectedClassroomId] = useState<string | null>(null)
  const classroomIds = new Set(schedule?.assignments.map((exam) => exam.classroomId))
  const firstClassroomId = classroomIds.values().next().value ?? null
  const classroomId =
    selectedClassroomId !== null && classroomIds.has(selectedClassroomId)
      ? selectedClassroomId
      : firstClassroomId

  if (selectedClassroomId !== classroomId) {
    setSelectedClassroomId(classroomId)
  }

  return (
    <>
      <Head>
        <title>Classrooms - Exam Scheduler</title>
      </Head>
      <PageHeader
        title="Classroom Schedule"
        subtitle="Exams held in each classroom by day and time slot."
      />
      {!schedule ? (
        <section className="rounded-md border border-slate-200 bg-white p-4">
          <h2 className="font-medium">No schedule has been generated</h2>
          <p className="mt-1 text-sm text-slate-600">
            Import the required data files and generate a schedule to see classroom exams.
          </p>
          <Link
            href="/import"
            className="mt-3 inline-block rounded-sm text-sm font-medium text-brand-700 underline underline-offset-4"
          >
            Go to Import Data
          </Link>
        </section>
      ) : classroomId === null ? (
        <p className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-600">
          The current schedule has no classroom assignments.
        </p>
      ) : (
        <section className="min-w-0" aria-label="Classroom timetable">
          <div className="mb-4 flex flex-wrap items-end gap-x-6 gap-y-3">
            <div>
              <label htmlFor="classroom" className="mb-1 block text-sm font-medium">
                Classroom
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
              Capacity unavailable
            </p>
          </div>
          <ClassroomMatrix schedule={schedule} classroomId={classroomId} />
        </section>
      )}
    </>
  )
}

function ClassroomMatrix({
  schedule,
  classroomId,
}: {
  schedule: ScheduleDto
  classroomId: string
}) {
  const slotLabels = new Map<number, string>()
  const examsByCell = new Map<string, ExamAssignmentDto[]>()

  for (const exam of schedule.assignments) {
    const { dayIndex, slotIndex, timeLabel } = exam.timeSlot
    if (timeLabel.trim() && !slotLabels.has(slotIndex)) {
      slotLabels.set(slotIndex, timeLabel)
    }
    if (exam.classroomId === classroomId) {
      const key = `${dayIndex}:${slotIndex}`
      const exams = examsByCell.get(key) ?? []
      exams.push(exam)
      examsByCell.set(key, exams)
    }
  }

  const rows: SlotRow[] = Array.from({ length: schedule.slotsPerDay }, (_, slotIndex) => ({
    slotIndex,
    label: slotLabels.get(slotIndex) ?? `Slot ${slotIndex + 1}`,
  }))
  const columns: DataTableColumn<SlotRow>[] = [
    {
      key: 'time-slot',
      header: 'Time slot',
      render: (row) => <span className="font-medium whitespace-nowrap">{row.label}</span>,
    },
    ...Array.from({ length: schedule.daysCount }, (_, dayIndex): DataTableColumn<SlotRow> => ({
      key: `day-${dayIndex}`,
      header: `Day ${dayIndex + 1}`,
      render: ({ slotIndex }) => {
        const exams = examsByCell.get(`${dayIndex}:${slotIndex}`)
        return exams ? (
          <ul className="space-y-1">
            {exams.map((exam) => (
              <li key={exam.courseId} className="rounded-md bg-brand-50 px-2 py-1.5">
                <p className="font-semibold text-brand-700">{exam.courseId}</p>
                <p className="text-slate-700">
                  {exam.studentIds.length} {exam.studentIds.length === 1 ? 'student' : 'students'}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-slate-600">Available</span>
        )
      },
    })),
  ]

  return (
    <div
      className="overflow-x-auto rounded-md border border-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 [&_td]:min-w-28 [&_td]:align-top [&_th]:bg-brand-50 [&_th]:whitespace-nowrap [&_th]:text-brand-700"
      tabIndex={0}
      role="region"
      aria-label={`Exam schedule for ${classroomId}`}
    >
      <DataTable columns={columns} rows={rows} getRowKey={(row) => String(row.slotIndex)} />
    </div>
  )
}
