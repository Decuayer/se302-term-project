import { CampusFilters, useCampusFilters } from './CampusFilters'
import { PrinterIcon } from './PrinterIcon'
import { useEffect, useMemo, useRef, useState } from 'react'
import { scheduleDate } from '../../core/config/examPeriod'
import { ExamPeriodPicker } from './ExamPeriodPicker'
import { Button } from './ui'
import type { ExamAssignmentDto, ScheduleDto } from '../../shared/ipcTypes'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { dailyCellKey, indexDailySchedule, type DailySlotRow } from '../lib/dailySchedule'
import { slotLabel } from '../lib/slotLabels'
import styles from '../styles/dailySchedule.module.css'
import { useEntityDetail } from './EntityDetailDrawer'
import { ExportMenuButton } from './ExportMenuButton'
import { useLanguage } from './LanguageProvider'
import { SlotCard } from './SlotCard'

type PrintMode = 'readable' | 'compact'

export function DailyScheduleView() {
  const schedule = useDisplayedSchedule()
  const { text } = useLanguage()
  const [editing, setEditing] = useState<ScheduleDto | null>(null)
  return (
    <div className={styles.page}>
      {!schedule ? (
        <ExamPeriodPicker />
      ) : (
        <>
          <div className="print:hidden">
            <Button
              onClick={() => setEditing(editing === schedule ? null : schedule)}
              aria-expanded={editing === schedule}
            >
              {text.calendar.edit}
            </Button>
          </div>
          {editing === schedule && <ExamPeriodPicker />}
          <DailyMatrix schedule={schedule} />
        </>
      )}
    </div>
  )
}
function PrintMenu({
  copy,
  onPrint,
}: {
  copy: ReturnType<typeof useLanguage>['text']['dailyView']
  onPrint: (mode: PrintMode) => void
}) {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const firstItem = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    firstItem.current?.focus()

    const closeOnPointer = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', closeOnPointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnPointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  const choose = (mode: PrintMode) => {
    setOpen(false)
    onPrint(mode)
  }

  return (
    <div className={styles.printControl} ref={container}>
      <button
        type="button"
        className={styles.printButton}
        aria-label={copy.print}
        title={copy.print}
        ref={trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <PrinterIcon />
      </button>
      {open && (
        <div className={styles.printMenu} role="menu" aria-label={copy.printMenu}>
          <button ref={firstItem} type="button" role="menuitem" onClick={() => choose('readable')}>
            <strong>{copy.readablePrint}</strong>
          </button>
          <button type="button" role="menuitem" onClick={() => choose('compact')}>
            <strong>{copy.compactPrint}</strong>
          </button>
        </div>
      )}
    </div>
  )
}

function DailyMatrix({ schedule: source }: { schedule: ScheduleDto }) {
  const view = useCampusFilters(source)
  const schedule = view.schedule ?? source
  const filtered = schedule !== source
  const { language, numbers, text } = useLanguage()
  const { demo } = useDemo()
  const { openEntity } = useEntityDetail()
  const periodSettings = schedule.period
  const copy = text.dailyView
  const [requestedDay, setRequestedDay] = useState<'all' | number>(0)
  const [printMode, setPrintMode] = useState<PrintMode>('readable')
  const [selectedCourse, setSelectedCourse] = useState<string | null>(null)
  const selectedExams = schedule.assignments.filter(
    (exam) =>
      exam.courseId === selectedCourse &&
      (requestedDay === 'all' || exam.timeSlot.dayIndex === requestedDay),
  )
  const { rows, assignmentsByCell } = useMemo(() => indexDailySchedule(schedule), [schedule])
  const selectedDay =
    requestedDay === 'all' || (requestedDay >= 0 && requestedDay < schedule.daysCount)
      ? requestedDay
      : 'all'
  const visibleDays =
    selectedDay === 'all'
      ? Array.from({ length: schedule.daysCount }, (_, dayIndex) => dayIndex)
      : [selectedDay]
  const dayExamCounts = Array.from({ length: schedule.daysCount }, (_, dayIndex) =>
    rows.reduce(
      (count, { slotIndex }) =>
        count + (assignmentsByCell.get(dailyCellKey(dayIndex, slotIndex))?.length ?? 0),
      0,
    ),
  )
  const totalExams = dayExamCounts.reduce((total, count) => total + count, 0)

  if (rows.length === 0 || schedule.daysCount < 1) {
    return (
      <>
        <p className="exam-panel exam-glass">{copy.noSlots}</p>
      </>
    )
  }

  return (
    <section
      className={styles.matrixCard}
      aria-labelledby="daily-matrix-heading"
      data-tour="daily-view"
    >
      <div className={styles.matrixIntro}>
        <div>
          <h2 id="daily-matrix-heading">{copy.matrix}</h2>
          <p>
            {copy.summary(
              numbers.format(totalExams),
              numbers.format(schedule.daysCount),
              numbers.format(schedule.slotsPerDay),
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <ExportMenuButton
            scope="daily"
            dayIndex={selectedDay === 'all' ? undefined : selectedDay}
            label={copy.exportMatrix}
          />
          <ExportMenuButton scope="rosters" label={copy.exportRosters} />
          <PrintMenu
            copy={copy}
            onPrint={(mode) => {
              setPrintMode(mode)
              window.setTimeout(() => window.print(), 0)
            }}
          />
        </div>
      </div>

      <div className="px-6 pb-3">
        <CampusFilters {...view} />
      </div>
      <div className={styles.toolbar}>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={copy.filter}>
          <Button
            variant={selectedDay === 'all' ? 'primary' : 'secondary'}
            onClick={() => setRequestedDay('all')}
          >
            {copy.allDays}
          </Button>
          <Button
            disabled={selectedDay === 'all' || selectedDay === 0}
            aria-label={text.calendar.previousDay}
            onClick={() => setRequestedDay(Number(selectedDay) - 1)}
          >
            ‹
          </Button>
          {Array.from({ length: Math.min(schedule.daysCount, 5) }, (_, i) => {
            const day =
              i +
              Math.max(
                0,
                Math.min(schedule.daysCount - 5, selectedDay === 'all' ? 0 : selectedDay - 2),
              )
            return (
              <Button
                key={day}
                aria-pressed={selectedDay === day}
                variant={selectedDay === day ? 'primary' : 'secondary'}
                onClick={() => setRequestedDay(day)}
              >
                {scheduleDate(schedule, day, language, 'tab')}
              </Button>
            )
          })}
          <Button
            disabled={selectedDay === 'all' || selectedDay === schedule.daysCount - 1}
            aria-label={text.calendar.nextDay}
            onClick={() => setRequestedDay(Number(selectedDay) + 1)}
          >
            ›
          </Button>
        </div>
        <div className={styles.legend} aria-label={copy.legend}>
          <span>
            <i data-status="occupied" aria-hidden="true" />
            {copy.occupied}
          </span>
          <span>
            <i data-status="available" aria-hidden="true" />
            {filtered ? text.campus.empty : copy.available}
          </span>
        </div>
      </div>

      <div
        id="daily-slot-matrix"
        className={styles.tableScroller}
        role="region"
        aria-labelledby="daily-matrix-heading"
        tabIndex={0}
      >
        <table className={styles.table} data-single-day={selectedDay !== 'all'}>
          <thead>
            <tr>
              <th scope="col" className={styles.cornerCell}>
                {copy.timeSlot}
              </th>
              {visibleDays.map((dayIndex) => {
                return (
                  <th key={dayIndex} scope="col" className={styles.dayHeader}>
                    <span>
                      {scheduleDate(
                        schedule,
                        dayIndex,
                        language,
                        selectedDay === 'all' ? 'short' : 'full',
                      )}
                    </span>

                    <small>{copy.exams(numbers.format(dayExamCounts[dayIndex]))}</small>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ slotIndex, timeLabel }) => (
              <tr key={slotIndex}>
                <th scope="row" className={styles.timeCell}>
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <circle cx="8" cy="8" r="5.5" />
                    <path d="M8 4.5V8l2.25 1.5" />
                  </svg>
                  <span>
                    {slotLabel(slotIndex, timeLabel, language, periodSettings?.slotLabels)}
                  </span>
                </th>
                {visibleDays.map((dayIndex) => {
                  const assignments = assignmentsByCell.get(dailyCellKey(dayIndex, slotIndex)) ?? []
                  const label = slotLabel(
                    slotIndex,
                    timeLabel,
                    language,
                    periodSettings?.slotLabels,
                  )
                  return (
                    <td key={dayIndex} className={styles.dayCell}>
                      {assignments.length > 0 ? (
                        <div
                          className={styles.assignments}
                          aria-label={`${scheduleDate(schedule, dayIndex, language)}, ${label}: ${copy.exams(numbers.format(assignments.length))}`}
                        >
                          {assignments.map((assignment, index) => (
                            <SlotCard
                              key={`${assignment.courseId}-${assignment.classroomId}-${index}`}
                              assignment={assignment}
                              selected={assignment.courseId === selectedCourse}
                              onSelect={(courseId) =>
                                setSelectedCourse((current) =>
                                  current === courseId ? null : courseId,
                                )
                              }
                              studentCountLabel={copy.students(
                                numbers.format(assignment.studentIds.length),
                              )}
                            />
                          ))}
                        </div>
                      ) : (
                        <div className={styles.availableCell}>
                          <span aria-hidden="true" />
                          {filtered ? text.campus.empty : copy.available}
                        </div>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selectedExams.length > 0 && selectedCourse && (
        <section className="exam-panel print:hidden" aria-live="polite">
          <div className="exam-panel-heading">
            <h3>
              {text.courseView.details} · {selectedCourse}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="exam-secondary-action"
                onClick={() => openEntity({ kind: 'course', id: selectedCourse })}
              >
                {copy.rosterAndDetails}
              </button>
              <ExportMenuButton
                scope="course"
                targetId={selectedCourse}
                label={copy.exportCourse}
              />
            </div>
          </div>
          <ul className="grid gap-1.5 text-sm">
            {selectedExams.map(({ classroomId, timeSlot, studentIds }, index) => (
              <li key={index} className="flex flex-wrap items-center gap-2">
                <span>
                  {scheduleDate(schedule, timeSlot.dayIndex, language)} ·{' '}
                  {slotLabel(timeSlot.slotIndex, timeSlot.timeLabel, language)} ·
                </span>
                <button
                  type="button"
                  className="font-semibold text-[var(--exam-navy)] underline underline-offset-2 hover:text-[var(--exam-orange)]"
                  onClick={() => openEntity({ kind: 'classroom', id: classroomId })}
                >
                  {classroomId}
                </button>
                <span>· {copy.students(numbers.format(studentIds.length))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <PrintDocument
        filtered={filtered}
        mode={printMode}
        demo={demo !== null}
        visibleDays={visibleDays}
        rows={rows}
        assignmentsByCell={assignmentsByCell}
        dayExamCounts={dayExamCounts}
        schedule={schedule}
      />
    </section>
  )
}

function PrintDocument({
  filtered,
  mode,
  demo,
  visibleDays,
  rows,
  assignmentsByCell,
  dayExamCounts,
  schedule,
}: {
  filtered: boolean
  mode: PrintMode
  demo: boolean
  visibleDays: number[]
  rows: DailySlotRow[]
  assignmentsByCell: Map<string, ExamAssignmentDto[]>
  dayExamCounts: number[]
  schedule: ScheduleDto
}) {
  const { language, numbers, text } = useLanguage()
  const copy = text.dailyView
  const visibleExamCount = visibleDays.reduce((count, day) => count + dayExamCounts[day], 0)
  const dayGroups = Array.from({ length: Math.ceil(visibleDays.length / 5) }, (_, index) =>
    visibleDays.slice(index * 5, index * 5 + 5),
  )
  const selectionLabel =
    visibleDays.length === schedule.daysCount
      ? copy.allDays
      : visibleDays.map((day) => scheduleDate(schedule, day, language)).join(', ')
  const timeLabel = ({ slotIndex, timeLabel: label }: DailySlotRow) =>
    slotLabel(slotIndex, label, language)

  return (
    <div className={styles.printDocument} data-print-mode={mode}>
      <header className={styles.printHeader}>
        <div>
          <p className={styles.printSource}>{copy.generatedFrom}</p>
          <h1>{copy.matrix}</h1>
          <p>
            {copy.printedSelection}: {selectionLabel} {filtered && text.campus.shown}
          </p>
          <p>
            {copy.summary(
              numbers.format(visibleExamCount),
              numbers.format(visibleDays.length),
              numbers.format(schedule.slotsPerDay),
            )}
          </p>
        </div>
        {demo && <strong className={styles.demoPrintLabel}>DEMO DATA</strong>}
      </header>

      {mode === 'readable' ? (
        <div className={styles.readablePrint}>
          {visibleDays.map((dayIndex) => (
            <section className={styles.printDay} key={dayIndex}>
              <div className={styles.printPageMeta}>
                <span>
                  {copy.matrix} · {copy.generatedFrom}
                </span>
                {demo && <strong>DEMO DATA</strong>}
              </div>
              <div className={styles.printDayHeading}>
                <h2>{scheduleDate(schedule, dayIndex, language)}</h2>
                <span>{copy.exams(numbers.format(dayExamCounts[dayIndex]))}</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{copy.timeSlot}</th>
                    <th scope="col">{copy.examDetails}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.slotIndex}>
                      <th scope="row">{timeLabel(row)}</th>
                      <td>
                        <PrintAssignments
                          assignments={
                            assignmentsByCell.get(dailyCellKey(dayIndex, row.slotIndex)) ?? []
                          }
                          studentLabel={copy.students}
                          numbers={numbers}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      ) : (
        <div className={styles.compactPrint}>
          {dayGroups.map((days, groupIndex) => (
            <section className={styles.printChunk} key={days.join('-')}>
              {dayGroups.length > 1 && (
                <div className={styles.printContinuation}>
                  <span>
                    {copy.matrix} · {copy.generatedFrom} · {groupIndex + 1}/{dayGroups.length}
                  </span>
                  {demo && <strong>DEMO DATA</strong>}
                </div>
              )}
              <table>
                <thead>
                  <tr>
                    <th scope="col">{copy.timeSlot}</th>
                    {days.map((dayIndex) => (
                      <th scope="col" key={dayIndex}>
                        {scheduleDate(schedule, dayIndex, language)}
                        <small>{copy.exams(numbers.format(dayExamCounts[dayIndex]))}</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.slotIndex}>
                      <th scope="row">{timeLabel(row)}</th>
                      {days.map((dayIndex) => (
                        <td key={dayIndex}>
                          <PrintAssignments
                            compact
                            assignments={
                              assignmentsByCell.get(dailyCellKey(dayIndex, row.slotIndex)) ?? []
                            }
                            studentLabel={copy.students}
                            numbers={numbers}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

function PrintAssignments({
  assignments,
  studentLabel,
  numbers,
  compact = false,
}: {
  assignments: ExamAssignmentDto[]
  studentLabel: (number: string) => string
  numbers: Intl.NumberFormat
  compact?: boolean
}) {
  const { text } = useLanguage()
  if (assignments.length === 0) return <span aria-label={text.common.empty}>—</span>

  return (
    <ul data-compact={compact}>
      {assignments.map((assignment, index) => (
        <li key={`${assignment.courseId}-${assignment.classroomId}-${index}`}>
          <strong>{assignment.courseId}</strong>
          <span>
            {assignment.classroomId} · {studentLabel(numbers.format(assignment.studentIds.length))}
          </span>
        </li>
      ))}
    </ul>
  )
}
