import { useMemo, useState } from 'react'
import type { ScheduleDto } from '../../shared/ipcTypes'
import { DemoModeControl } from '../demo/DemoControls'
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
import { Badge, Button, Card, CardHeader, FormField, Input, Select } from './ui'

const messages = {
  en: {
    search: 'Search student IDs',
    searchHint: 'Enter all or part of a student ID.',
    studentId: 'Student ID',
    choose: 'Choose a student ID',
    matches: (count: string) => `Matching IDs: ${count}`,
    noMatches: 'No student IDs match your search.',
    noSchedule: 'No schedule has been generated',
    realEmpty: 'Import the required data files and generate a schedule to see student exams.',
    demoEmpty: 'Load the shared sample timetable to explore student schedules in Demo Mode.',
    loadDemo: 'Load sample timetable',
    noStudents: 'The current timetable contains no scheduled student IDs.',
    noExams: 'No exams scheduled for this student.',
    summary: 'Student summary',
    exams: 'Total exams',
    days: 'Exam days',
    knownDays: 'Known exam days',
    checks: 'Timetable checks',
    checksHint:
      'Checks for overlapping slots, consecutive slots, and more than two exams in a day.',
    noIssues: 'No timing issues found',
    incomplete: 'Some exam times are missing. Timetable checks are incomplete.',
    flagged: (count: string) => `Checks flagged: ${count}`,
    timetable: 'Exam timetable',
    calendar: 'Daily calendar',
    print: 'Print timetable',
    inspectStudent: 'Inspect Details',
    exportStudent: 'Export Student',
    exportAllStudents: 'Export All Students',
    quickPick: 'Quick click to inspect a student:',
    issues: {
      dailyLimit: 'More than two exams on the same day',
      sameSlot: 'Multiple exams in the same slot',
      consecutive: 'Exams in consecutive slots',
    },
  },
  tr: {
    search: 'Öğrenci numarası ara',
    searchHint: 'Öğrenci numarasının tamamını veya bir bölümünü girin.',
    studentId: 'Öğrenci numarası',
    choose: 'Öğrenci numarası seçin',
    matches: (count: string) => `Eşleşen numara sayısı: ${count}`,
    noMatches: 'Aramanızla eşleşen öğrenci numarası bulunamadı.',
    noSchedule: 'Henüz bir sınav çizelgesi oluşturulmadı',
    realEmpty:
      'Öğrenci sınavlarını görmek için gerekli veri dosyalarını içe aktarın ve çizelge oluşturun.',
    demoEmpty: 'Demo Modunda öğrenci sınavlarını incelemek için ortak örnek çizelgeyi yükleyin.',
    loadDemo: 'Örnek çizelgeyi yükle',
    noStudents: 'Mevcut çizelgede öğrenci numarası bulunmuyor.',
    noExams: 'Bu öğrenci için planlanmış sınav yok.',
    summary: 'Öğrenci özeti',
    exams: 'Toplam sınav',
    days: 'Sınav günü sayısı',
    knownDays: 'Bilinen sınav günü sayısı',
    checks: 'Çizelge kontrolleri',
    checksHint:
      'Çakışan ve ardışık oturumlar ile aynı güne düşen ikiden fazla sınav kontrol edilir.',
    noIssues: 'Saat çakışması bulunmadı',
    incomplete: 'Bazı sınav saatleri eksik. Çizelge kontrolleri tamamlanamadı.',
    flagged: (count: string) => `İşaretlenen kontrol sayısı: ${count}`,
    timetable: 'Sınav çizelgesi',
    calendar: 'Günlük takvim',
    print: 'Çizelgeyi yazdır',
    inspectStudent: 'Detay Panelinde Aç',
    exportStudent: 'Öğrenciyi Aktar',
    exportAllStudents: 'Tüm Öğrencileri Aktar',
    quickPick: 'Hızlı seçim için öğrenciye tıklayın:',
    issues: {
      dailyLimit: 'Aynı gün ikiden fazla sınav',
      sameSlot: 'Aynı oturumda birden fazla sınav',
      consecutive: 'Ardışık oturumlarda sınav',
    },
  },
}

export function StudentScheduleView() {
  const { language, text } = useLanguage()
  const { demo, dispatch } = useDemo()
  const schedule = useDisplayedSchedule()
  const realStudentIds = useAppStore((state) => state.lastResult?.studentIds)
  const studentIds = (demo ? demo.lastResult?.studentIds : realStudentIds) ?? []
  const copy = messages[language]

  return (
    <div className={styles.page}>
      <PageHeader title={text.studentSchedule} subtitle={text.studentSubtitle} />
      <DemoModeControl />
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
  const copy = messages[language]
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

  if (ids.length === 0) return <Card>{copy.noStudents}</Card>

  const selectedId = requestedId !== null && ids.includes(requestedId) ? requestedId : ids[0]
  const matches = filterStudentIds(ids, query)
  const { rows, dayCount, incompleteDays, incompleteTiming, issues } = summarizeStudentExams(
    byStudent.get(selectedId) ?? [],
  )
  const formatDay = (index: number) => courseView.dayNumber(numbers.format(index + 1))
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
      <Card aria-label={copy.studentId} className="print:hidden">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={copy.search}
            htmlFor="student-search"
            helperText={copy.searchHint}
            helperId="student-search-hint"
          >
            <Input
              id="student-search"
              type="search"
              aria-describedby="student-search-hint"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </FormField>
          <FormField label={copy.studentId} htmlFor="student-id">
            <Select
              id="student-id"
              aria-describedby="student-search-results"
              aria-controls="student-timetable"
              disabled={matches.length === 0}
              value={matches.includes(selectedId) ? selectedId : ''}
              onChange={(event) => setRequestedId(event.currentTarget.value)}
            >
              <option value="" disabled>
                {copy.choose}
              </option>
              {matches.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </Select>
            <p className="type-caption" id="student-search-results" role="status">
              {matches.length > 0 ? copy.matches(numbers.format(matches.length)) : copy.noMatches}
            </p>
          </FormField>
        </div>

        {matches.length > 0 && (
          <div className="border-t border-[var(--color-border-subtle)] pt-3">
            <p className="type-caption mb-2">{copy.quickPick}</p>
            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto py-1 pe-1">
              {matches.slice(0, 40).map((id) => {
                const count = byStudent.get(id)?.length ?? 0
                const active = id === selectedId
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRequestedId(id)}
                    className={[
                      'rounded-[var(--radius-control)] border px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'border-[var(--color-accent-500)] bg-[var(--color-accent-50)] font-semibold text-[var(--color-primary-900)]'
                        : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] text-[var(--color-ink-secondary)] hover:border-[var(--color-primary-500)]',
                    ].join(' ')}
                  >
                    {id}{' '}
                    <span className="text-[11px] text-[var(--color-ink-muted)] tabular-nums">
                      ({numbers.format(count)})
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </Card>

      <Card aria-labelledby="student-summary-title">
        <CardHeader
          title={copy.summary}
          headingId="student-summary-title"
          actions={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <Button
                variant="secondary"
                onClick={() => openEntity({ kind: 'student', id: selectedId })}
              >
                {copy.inspectStudent}
              </Button>
              <ExportMenuButton scope="student" targetId={selectedId} label={copy.exportStudent} />
              <ExportMenuButton scope="students" label={copy.exportAllStudents} />
              <Button variant="secondary" onClick={() => window.print()}>
                {copy.print}
              </Button>
            </div>
          }
        />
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
      </Card>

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
              dayIndex={dayIndex}
              slotLabels={slots.map(({ slotIndex, timeLabel }) =>
                slotLabel(slotIndex, timeLabel, language),
              )}
              exams={rows.filter((exam) => exam.dayIndex === dayIndex)}
            />
          ))}
        </div>
      </Card>
    </div>
  )
}
