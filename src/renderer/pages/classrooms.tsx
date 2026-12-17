/**
 * @file classrooms.tsx
 * @module renderer/pages
 *
 * Responsibility: Classroom Schedule view. Lists every imported classroom with its
 * real capacity (D-07, issue #17), clickable overview cards, a day x slot matrix
 * with clickable exam cards opening detailed student seating rosters, and scoped exports.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-3
 * References: architecture.png (Classroom Schedule View), SRS FR-12
 */
import Head from 'next/head'
import { useMemo, useState } from 'react'
import { formatExamDayDate } from '../../core/config/settings'
import type { ScheduleDto } from '../../shared/ipcTypes'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { useEntityDetail } from '../components/EntityDetailDrawer'
import { ExportMenuButton } from '../components/ExportMenuButton'
import { useLanguage } from '../components/LanguageProvider'
import { PageHeader } from '../components/PageHeader'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { dailyCellKey, indexDailySchedule, type DailySlotRow } from '../lib/dailySchedule'
import { slotLabel } from '../lib/slotLabels'
import { useAppStore } from '../store/useAppStore'

const naturalCompare = new Intl.Collator('en', { numeric: true }).compare

export default function ClassroomsPage() {
  const { language, text, numbers } = useLanguage()
  const copy = text.classroomView
  const { demo } = useDemo()
  const schedule = useDisplayedSchedule()
  const realClassrooms = useAppStore((state) => state.lastResult?.classrooms)
  const { openEntity } = useEntityDetail()
  const [selectedClassroomId, setSelectedClassroomId] = useState<string | null>(null)

  const capacityMap = useMemo(() => {
    const map = new Map<string, number>()
    if (demo) {
      for (const [id, cap] of Object.entries(demo.classroomCapacities)) {
        map.set(id, cap)
      }
    } else {
      for (const room of realClassrooms ?? []) {
        map.set(room.classroomId, room.capacity)
      }
    }
    return map
  }, [demo, realClassrooms])

  const classroomIds = useMemo(() => {
    const ids = new Set<string>()
    for (const exam of schedule?.assignments ?? []) ids.add(exam.classroomId)
    for (const id of capacityMap.keys()) ids.add(id)
    return [...ids].sort(naturalCompare)
  }, [schedule, capacityMap])

  const examCountsByRoom = useMemo(() => {
    const counts = new Map<string, number>()
    for (const exam of schedule?.assignments ?? []) {
      counts.set(exam.classroomId, (counts.get(exam.classroomId) ?? 0) + 1)
    }
    return counts
  }, [schedule])

  const firstClassroomId = classroomIds[0] ?? null
  const classroomId =
    selectedClassroomId !== null && classroomIds.includes(selectedClassroomId)
      ? selectedClassroomId
      : firstClassroomId

  const capacity = classroomId === null ? undefined : capacityMap.get(classroomId)

  return (
    <>
      <Head>
        <title>{`${copy.title} - Exam Scheduler`}</title>
      </Head>
      <PageHeader title={copy.title} subtitle={copy.subtitle} />
      {!schedule ? (
        <EmptyState title={text.courseView.noSchedule} message={copy.importPrompt} />
      ) : classroomId === null ? (
        <p className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-600">
          {copy.noExams}
        </p>
      ) : (
        <section className="grid min-w-0 gap-4" aria-label={copy.timetable}>
          {/* Classroom selector + capacity + detail & export toolbar */}
          <div className="exam-panel exam-glass">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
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
                    {classroomIds.map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                </div>
                <p id="classroom-capacity" className="pb-2 text-sm font-medium text-slate-700">
                  {capacity === undefined
                    ? copy.noCapacity
                    : copy.capacity(numbers.format(capacity))}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="exam-secondary-action"
                  onClick={() => openEntity({ kind: 'classroom', id: classroomId })}
                >
                  {language === 'tr' ? 'Sınıf & Yoklama Detayı' : 'Inspect Room & Rosters'}
                </button>
                <ExportMenuButton
                  scope="classroom"
                  targetId={classroomId}
                  label={language === 'tr' ? 'Bu Sınıfı Aktar' : 'Export Room'}
                />
                <ExportMenuButton
                  scope="classrooms"
                  label={language === 'tr' ? 'Tüm Sınıfları Aktar' : 'Export All Rooms'}
                />
              </div>
            </div>

            {/* Clickable Classroom Cards Strip */}
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
              {classroomIds.map((id) => {
                const cap = capacityMap.get(id)
                const exams = examCountsByRoom.get(id) ?? 0
                const isSelected = id === classroomId
                return (
                  <div
                    key={id}
                    className={`flex flex-col justify-between rounded-xl border p-2.5 text-xs transition ${
                      isSelected
                        ? 'border-[var(--exam-orange)] bg-orange-50/70 ring-1 ring-[var(--exam-orange)]'
                        : 'border-slate-200 bg-white hover:border-slate-400'
                    }`}
                  >
                    <button
                      type="button"
                      className="text-left"
                      onClick={() => setSelectedClassroomId(id)}
                    >
                      <p className="truncate font-bold text-[var(--exam-navy)]">{id}</p>
                      <p className="text-slate-600">
                        {cap !== undefined ? `${numbers.format(cap)} ` : ''}
                        {language === 'tr' ? 'koltuk' : 'seats'} · {numbers.format(exams)}{' '}
                        {language === 'tr' ? 'sınav' : 'exams'}
                      </p>
                    </button>
                    <button
                      type="button"
                      className="mt-1.5 self-start text-[11px] font-semibold text-brand-700 underline underline-offset-2 hover:text-[var(--exam-orange)]"
                      onClick={() => openEntity({ kind: 'classroom', id })}
                    >
                      {language === 'tr' ? 'Öğrenci listesi →' : 'Roster details →'}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          <ClassroomMatrix
            schedule={schedule}
            classroomId={classroomId}
            capacity={capacity}
            onSelectCourse={(courseId) => openEntity({ kind: 'course', id: courseId })}
          />
        </section>
      )}
    </>
  )
}

function ClassroomMatrix({
  schedule,
  classroomId,
  capacity,
  onSelectCourse,
}: {
  schedule: ScheduleDto
  classroomId: string
  capacity: number | undefined
  onSelectCourse: (courseId: string) => void
}) {
  const { language, text, numbers } = useLanguage()
  const periodSettings = useAppStore((state) => state.settings.period)
  const copy = text.classroomView
  const { rows, assignmentsByCell } = useMemo(() => indexDailySchedule(schedule), [schedule])
  const columns: DataTableColumn<DailySlotRow>[] = [
    {
      key: 'time-slot',
      header: text.courseView.time,
      render: ({ timeLabel, slotIndex }) => (
        <span className="font-medium whitespace-nowrap">
          {slotLabel(slotIndex, timeLabel, language, periodSettings.slotLabels)}
        </span>
      ),
    },
    ...Array.from({ length: schedule.daysCount }, (_, dayIndex): DataTableColumn<DailySlotRow> => {
      const baseDay = text.courseView.dayNumber(numbers.format(dayIndex + 1))
      const dateStr = formatExamDayDate(
        dayIndex,
        periodSettings.startDate,
        periodSettings.skipWeekends,
        language,
      )
      return {
        key: `day-${dayIndex}`,
        header: dateStr ? `${baseDay} (${dateStr})` : baseDay,
        render: ({ slotIndex }) => {
          const exams =
            assignmentsByCell
              .get(dailyCellKey(dayIndex, slotIndex))
              ?.filter((exam) => exam.classroomId === classroomId) ?? []
          return exams.length > 0 ? (
            <ul className="space-y-1">
              {exams.map((exam, index) => (
                <li key={`${exam.courseId}-${index}`}>
                  <button
                    type="button"
                    onClick={() => onSelectCourse(exam.courseId)}
                    className="w-full rounded-md border border-transparent bg-brand-50 px-2 py-1.5 text-left transition hover:border-[var(--exam-orange)] hover:bg-orange-50/70"
                    title={
                      language === 'tr'
                        ? `${exam.courseId} sınav detayını ve öğrenci listesini gör`
                        : `Inspect ${exam.courseId} details and student roster`
                    }
                  >
                    <p className="font-semibold text-brand-700">{exam.courseId}</p>
                    <p className="text-slate-700">
                      {capacity === undefined
                        ? copy.studentCount(numbers.format(exam.studentIds.length))
                        : copy.occupancy(
                            numbers.format(exam.studentIds.length),
                            numbers.format(capacity),
                          )}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-slate-600">{text.freeSlot}</span>
          )
        },
      }
    }),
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
