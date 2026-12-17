import { useEffect, useMemo, useRef, useState } from 'react'
import { formatExamDayDate } from '../../core/config/settings'
import type { ExamAssignmentDto, ScheduleDto } from '../../shared/ipcTypes'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { EmptyState } from './EmptyState'
import { demoMessages } from '../demo/messages'
import { dailyCellKey, indexDailySchedule, type DailySlotRow } from '../lib/dailySchedule'
import { slotLabel } from '../lib/slotLabels'
import { useAppStore } from '../store/useAppStore'
import styles from '../styles/dailySchedule.module.css'
import { useEntityDetail } from './EntityDetailDrawer'
import { ExportMenuButton } from './ExportMenuButton'
import { useLanguage } from './LanguageProvider'
import { SlotCard } from './SlotCard'

const messages = {
  en: {
    noSchedule: 'No schedule has been generated',
    realEmpty: 'Import the required data files and generate a schedule to view the daily matrix.',
    demoEmpty: 'Load the shared sample timetable to preview the daily matrix in Demo Mode.',
    loadDemo: 'Load sample timetable',
    noSlots: 'The current schedule does not contain any time slots.',
    filter: 'Exam day',
    allDays: 'All days',
    day: (number: string) => `Day ${number}`,
    timeSlot: 'Time slot',
    occupied: 'Occupied',
    available: 'Available',
    legend: 'Slot status',
    matrix: 'Daily exam timetable',
    students: (number: string) => `${number} students`,
    exams: (number: string) => `${number} exams`,
    summary: (exams: string, days: string, slots: string) =>
      `${exams} exams · ${days} days · ${slots} slots`,
    print: 'Print',
    printMenu: 'Print format',
    readablePrint: 'Readable Print',
    compactPrint: 'Compact Print',
    generatedFrom: 'Generated from Exam Scheduler',
    printedSelection: 'Printed selection',
    examDetails: 'Exams',
  },
  tr: {
    noSchedule: 'Henüz bir sınav çizelgesi oluşturulmadı',
    realEmpty:
      'Günlük oturum tablosunu görmek için gerekli veri dosyalarını içe aktarın ve çizelge oluşturun.',
    demoEmpty:
      'Demo Modunda günlük oturum tablosunu incelemek için ortak örnek çizelgeyi yükleyin.',
    loadDemo: 'Örnek çizelgeyi yükle',
    noSlots: 'Mevcut çizelgede görüntülenecek bir oturum bulunmuyor.',
    filter: 'Sınav günü',
    allDays: 'Tüm günler',
    day: (number: string) => `${number}. gün`,
    timeSlot: 'Oturum',
    occupied: 'Dolu',
    available: 'Uygun',
    legend: 'Oturum durumu',
    matrix: 'Günlük sınav çizelgesi',
    students: (number: string) => `${number} öğrenci`,
    exams: (number: string) => `${number} sınav`,
    summary: (exams: string, days: string, slots: string) =>
      `${exams} sınav · ${days} gün · ${slots} oturum`,
    print: 'Yazdır',
    printMenu: 'Çıktı biçimi',
    readablePrint: 'Okunaklı Çıktı',
    compactPrint: 'Kompakt Çıktı',
    generatedFrom: 'Exam Scheduler tarafından oluşturuldu',
    printedSelection: 'Yazdırılan seçim',
    examDetails: 'Sınavlar',
  },
}

type PrintMode = 'readable' | 'compact'

export function DailyScheduleView() {
  const { demo, dispatch } = useDemo()
  const schedule = useDisplayedSchedule()
  const { language } = useLanguage()
  const copy = messages[language]

  return (
    <div className={styles.page}>
      {!schedule ? (
        <>
          <DailyModeControl />
          <EmptyState
            title={copy.noSchedule}
            message={demo ? copy.demoEmpty : copy.realEmpty}
            action={
              demo ? (
                <button
                  type="button"
                  className="exam-primary-action justify-self-start"
                  onClick={() => dispatch({ type: 'load', scenario: 'generated' })}
                >
                  {copy.loadDemo}
                </button>
              ) : undefined
            }
          />
        </>
      ) : (
        <DailyMatrix key={demo ? 'demo' : 'real'} schedule={schedule} />
      )}
    </div>
  )
}

function DailyModeControl() {
  const { available, demo, loading, entryBlocked, loadFailed, enterDemo, exitDemo } = useDemo()
  const { language } = useLanguage()
  const copy = demoMessages[language]
  if (!available) return null

  return (
    <div className={styles.modeBlock}>
      <div className={styles.segmented} role="group" aria-label={copy.mode}>
        <button type="button" aria-pressed={demo === null} onClick={exitDemo}>
          {copy.real}
        </button>
        <button
          type="button"
          aria-pressed={demo !== null}
          disabled={loading || entryBlocked}
          onClick={enterDemo}
        >
          {copy.demo}
        </button>
      </div>
      {loading && <p role="status">{copy.loading}</p>}
      {loadFailed && <p role="alert">{copy.loadFailed}</p>}
    </div>
  )
}

function PrintMenu({
  copy,
  onPrint,
}: {
  copy: (typeof messages)['en']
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
        ref={trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M5 7V2.5h10V7M5 14H3.5A1.5 1.5 0 0 1 2 12.5v-4A1.5 1.5 0 0 1 3.5 7h13A1.5 1.5 0 0 1 18 8.5v4a1.5 1.5 0 0 1-1.5 1.5H15M5 11h10v6.5H5zM15 9.5h.01" />
        </svg>
        {copy.print}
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

function DailyMatrix({ schedule }: { schedule: ScheduleDto }) {
  const { language, numbers, text } = useLanguage()
  const { demo } = useDemo()
  const { openEntity } = useEntityDetail()
  const periodSettings = useAppStore((state) => state.settings.period)
  const copy = messages[language]
  const [requestedDay, setRequestedDay] = useState<'all' | number>('all')
  const [printMode, setPrintMode] = useState<PrintMode>('readable')
  const [selectedCourse, setSelectedCourse] = useState<string | null>(null)
  const selectedExams = schedule.assignments.filter((exam) => exam.courseId === selectedCourse)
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
        <DailyModeControl />
        <p className="exam-panel exam-glass">{copy.noSlots}</p>
      </>
    )
  }

  return (
    <section className={styles.matrixCard} aria-labelledby="daily-matrix-heading">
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
            label={language === 'tr' ? 'Matrisi Aktar' : 'Export Matrix'}
          />
          <ExportMenuButton
            scope="rosters"
            label={language === 'tr' ? 'Yoklama Listeleri' : 'Export Rosters'}
          />
          <PrintMenu
            copy={copy}
            onPrint={(mode) => {
              setPrintMode(mode)
              window.setTimeout(() => window.print(), 0)
            }}
          />
        </div>
      </div>

      <div className={styles.toolbar}>
        <DailyModeControl />
        <div className={styles.filter}>
          <label htmlFor="daily-day-filter">{copy.filter}</label>
          <select
            id="daily-day-filter"
            aria-controls="daily-slot-matrix"
            value={selectedDay}
            onChange={(event) =>
              setRequestedDay(
                event.currentTarget.value === 'all'
                  ? 'all'
                  : Number.parseInt(event.currentTarget.value, 10),
              )
            }
          >
            <option value="all">{copy.allDays}</option>
            {Array.from({ length: schedule.daysCount }, (_, dayIndex) => (
              <option key={dayIndex} value={dayIndex}>
                {copy.day(numbers.format(dayIndex + 1))}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.legend} aria-label={copy.legend}>
          <span>
            <i data-status="occupied" aria-hidden="true" />
            {copy.occupied}
          </span>
          <span>
            <i data-status="available" aria-hidden="true" />
            {copy.available}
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
                const dateStr = formatExamDayDate(
                  dayIndex,
                  periodSettings.startDate,
                  periodSettings.skipWeekends,
                  language,
                )
                return (
                  <th key={dayIndex} scope="col" className={styles.dayHeader}>
                    <span>{copy.day(numbers.format(dayIndex + 1))}</span>
                    {dateStr && <small className="font-normal opacity-80">{dateStr}</small>}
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
                    {slotLabel(slotIndex, timeLabel, language, periodSettings.slotLabels)}
                  </span>
                </th>
                {visibleDays.map((dayIndex) => {
                  const assignments = assignmentsByCell.get(dailyCellKey(dayIndex, slotIndex)) ?? []
                  const label = slotLabel(slotIndex, timeLabel, language, periodSettings.slotLabels)
                  return (
                    <td key={dayIndex} className={styles.dayCell}>
                      {assignments.length > 0 ? (
                        <div
                          className={styles.assignments}
                          aria-label={`${copy.day(numbers.format(dayIndex + 1))}, ${label}: ${copy.exams(numbers.format(assignments.length))}`}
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
                          {copy.available}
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
                {language === 'tr' ? 'Öğrenci Listesi & Detaylar' : 'Student Roster & Details'}
              </button>
              <ExportMenuButton
                scope="course"
                targetId={selectedCourse}
                label={language === 'tr' ? 'Dersi Aktar' : 'Export Course'}
              />
            </div>
          </div>
          <ul className="grid gap-1.5 text-sm">
            {selectedExams.map(({ classroomId, timeSlot, studentIds }, index) => (
              <li key={index} className="flex flex-wrap items-center gap-2">
                <span>
                  {copy.day(numbers.format(timeSlot.dayIndex + 1))} ·{' '}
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
  mode,
  demo,
  visibleDays,
  rows,
  assignmentsByCell,
  dayExamCounts,
  schedule,
}: {
  mode: PrintMode
  demo: boolean
  visibleDays: number[]
  rows: DailySlotRow[]
  assignmentsByCell: Map<string, ExamAssignmentDto[]>
  dayExamCounts: number[]
  schedule: ScheduleDto
}) {
  const { language, numbers } = useLanguage()
  const copy = messages[language]
  const visibleExamCount = visibleDays.reduce((count, day) => count + dayExamCounts[day], 0)
  const dayGroups = Array.from({ length: Math.ceil(visibleDays.length / 5) }, (_, index) =>
    visibleDays.slice(index * 5, index * 5 + 5),
  )
  const selectionLabel =
    visibleDays.length === schedule.daysCount
      ? copy.allDays
      : visibleDays.map((day) => copy.day(numbers.format(day + 1))).join(', ')
  const timeLabel = ({ slotIndex, timeLabel: label }: DailySlotRow) =>
    slotLabel(slotIndex, label, language)

  return (
    <div className={styles.printDocument} data-print-mode={mode}>
      <header className={styles.printHeader}>
        <div>
          <p className={styles.printSource}>{copy.generatedFrom}</p>
          <h1>{copy.matrix}</h1>
          <p>
            {copy.printedSelection}: {selectionLabel}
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
                <h2>{copy.day(numbers.format(dayIndex + 1))}</h2>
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
                        {copy.day(numbers.format(dayIndex + 1))}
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
  if (assignments.length === 0) return <span aria-label="Empty">—</span>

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
