import { matchesRoom } from '../lib/campus'
import { CampusFilters, useCampusFilters } from '../components/CampusFilters'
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
import { scheduleDate } from '../../core/config/examPeriod'
import type { ScheduleDto } from '../../shared/ipcTypes'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { useEntityDetail } from '../components/EntityDetailDrawer'
import { ExportMenuButton } from '../components/ExportMenuButton'
import { useLanguage } from '../components/LanguageProvider'
import { Badge, Button, Card, CardHeader, FormField, PageLayout, Select } from '../components/ui'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import {
  buildClassroomCapacityMap,
  countExamsByClassroom,
  getClassroomSlotExams,
  listClassroomIds,
} from '../lib/classroomSchedule'
import { dailyCellKey, indexDailySchedule, type DailySlotRow } from '../lib/dailySchedule'
import { slotLabel } from '../lib/slotLabels'
import { useAppStore } from '../store/useAppStore'

export default function ClassroomsPage() {
  const { text, numbers } = useLanguage()
  const copy = text.classroomView
  const { demo, dispatch } = useDemo()
  const view = useCampusFilters(useDisplayedSchedule())
  const { schedule } = view
  const realClassrooms = useAppStore((state) => state.lastResult?.classrooms)
  const { openEntity } = useEntityDetail()
  const [selectedClassroomId, setSelectedClassroomId] = useState<string | null>(null)

  const capacityMap = useMemo(
    () => buildClassroomCapacityMap(realClassrooms, demo?.classroomCapacities ?? null),
    [demo, realClassrooms],
  )

  const classroomIds = useMemo(() => {
    const matching = new Set(schedule?.assignments.map((a) => a.classroomId))
    return listClassroomIds(schedule, capacityMap).filter(
      (id) =>
        matchesRoom(id, view.filters, view.rules) &&
        (!(view.filters.prefix || view.filters.query.trim()) || matching.has(id)),
    )
  }, [schedule, capacityMap, view.filters, view.rules])

  const examCountsByRoom = useMemo(() => countExamsByClassroom(schedule), [schedule])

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
      <PageLayout title={copy.title} description={copy.subtitle}>
        {schedule && (
          <Card>
            <CampusFilters {...view} />
          </Card>
        )}
        {!schedule ? (
          demo ? (
            <EmptyState
              title={text.courseView.noSchedule}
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
            <EmptyState title={text.courseView.noSchedule} message={copy.importPrompt} />
          )
        ) : classroomId === null ? (
          <Card>{text.campus.empty}</Card>
        ) : (
          <section className="grid w-full min-w-0 gap-5" aria-label={copy.timetable}>
            <Card>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-4">
                  <FormField label={text.courseView.room} htmlFor="classroom" className="w-60">
                    <Select
                      id="classroom"
                      aria-describedby="classroom-capacity"
                      value={classroomId}
                      onChange={(event) => setSelectedClassroomId(event.currentTarget.value)}
                    >
                      {classroomIds.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <div className="pb-1.5">
                    <Badge
                      id="classroom-capacity"
                      variant={capacity === undefined ? 'neutral' : 'info'}
                    >
                      {capacity === undefined
                        ? copy.noCapacity
                        : copy.capacity(numbers.format(capacity))}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => openEntity({ kind: 'classroom', id: classroomId })}
                  >
                    {copy.inspectRoom}
                  </Button>
                  <ExportMenuButton
                    scope="classroom"
                    targetId={classroomId}
                    label={copy.exportRoom}
                  />
                  <ExportMenuButton scope="classrooms" label={copy.exportAllRooms} />
                </div>
              </div>

              <div className="mt-1 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
                {classroomIds.map((id) => {
                  const cap = capacityMap.get(id)
                  const exams = examCountsByRoom.get(id) ?? 0
                  const isSelected = id === classroomId
                  return (
                    <div
                      key={id}
                      className={[
                        'flex flex-col justify-between rounded-[12px] border p-3 text-xs transition-colors',
                        isSelected
                          ? 'border-[var(--color-accent-500)] bg-[var(--color-accent-50)] ring-1 ring-[var(--color-accent-500)]'
                          : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] hover:border-[var(--color-primary-500)]',
                      ].join(' ')}
                    >
                      <button
                        type="button"
                        className="text-left"
                        onClick={() => setSelectedClassroomId(id)}
                      >
                        <p
                          className="truncate font-semibold text-[var(--color-primary-900)]"
                          title={id}
                        >
                          {id}
                        </p>
                        <p className="mt-0.5 text-[var(--color-ink-muted)] tabular-nums">
                          {cap !== undefined ? `${numbers.format(cap)} ` : ''}
                          {copy.seats} · {numbers.format(exams)} {copy.exams}
                        </p>
                      </button>
                      <button
                        type="button"
                        className="exam-text-link mt-2 self-start whitespace-nowrap text-xs"
                        onClick={() => openEntity({ kind: 'classroom', id })}
                      >
                        {copy.rosterDetails}
                      </button>
                    </div>
                  )
                })}
              </div>
            </Card>

            <ClassroomMatrix
              schedule={schedule}
              source={view.source ?? schedule}
              classroomId={classroomId}
              capacity={capacity}
              onSelectCourse={(courseId) => openEntity({ kind: 'course', id: courseId })}
            />
          </section>
        )}
      </PageLayout>
    </>
  )
}

function ClassroomMatrix({
  source,
  schedule,
  classroomId,
  capacity,
  onSelectCourse,
}: {
  source: ScheduleDto
  schedule: ScheduleDto
  classroomId: string
  capacity: number | undefined
  onSelectCourse: (courseId: string) => void
}) {
  const { language, text, numbers } = useLanguage()
  const periodSettings = schedule.period
  const copy = text.classroomView
  const { rows, assignmentsByCell } = useMemo(() => indexDailySchedule(schedule), [schedule])
  const occupied = useMemo(
    () =>
      new Set(
        source.assignments
          .filter((a) => a.classroomId === classroomId)
          .map((a) => dailyCellKey(a.timeSlot.dayIndex, a.timeSlot.slotIndex)),
      ),
    [source, classroomId],
  )
  const columns: DataTableColumn<DailySlotRow>[] = [
    {
      key: 'time-slot',
      header: text.courseView.time,
      render: ({ timeLabel, slotIndex }) => (
        <span className="font-semibold text-[var(--color-primary-900)] whitespace-nowrap tabular-nums">
          {slotLabel(slotIndex, timeLabel, language, periodSettings?.slotLabels)}
        </span>
      ),
    },
    ...Array.from({ length: schedule.daysCount }, (_, dayIndex): DataTableColumn<DailySlotRow> => {
      return {
        key: `day-${dayIndex}`,
        header: scheduleDate(schedule, dayIndex, language),
        render: ({ slotIndex }) => {
          const exams = getClassroomSlotExams(
            assignmentsByCell.get(dailyCellKey(dayIndex, slotIndex)),
            classroomId,
          )
          return exams.length > 0 ? (
            <ul className="space-y-1.5">
              {exams.map((exam, index) => (
                <li key={`${exam.courseId}-${index}`}>
                  <button
                    type="button"
                    onClick={() => onSelectCourse(exam.courseId)}
                    className="w-full rounded-[var(--radius-control)] border border-[var(--color-primary-200)] bg-[var(--color-primary-50)] px-2.5 py-2 text-left transition-colors hover:border-[var(--color-accent-500)] hover:bg-[var(--color-accent-50)]"
                    title={copy.inspectCourseTitle(exam.courseId)}
                  >
                    <p className="font-semibold text-[var(--color-primary-900)]">{exam.courseId}</p>
                    <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)] tabular-nums">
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
            <span className="text-xs text-[var(--color-ink-muted)]">
              {occupied.has(dailyCellKey(dayIndex, slotIndex))
                ? text.campus.outside
                : text.freeSlot}
            </span>
          )
        },
      }
    }),
  ]

  return (
    <Card>
      <CardHeader title={`${copy.timetable} · ${classroomId}`} />
      <DataTable
        columns={columns}
        rows={rows}
        getRowKey={(row) => String(row.slotIndex)}
        ariaLabel={`${copy.timetable} · ${classroomId}`}
      />
    </Card>
  )
}
