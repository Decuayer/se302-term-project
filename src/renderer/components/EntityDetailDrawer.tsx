/**
 * @file EntityDetailDrawer.tsx
 * @module renderer/components
 *
 * Responsibility: Cross-linked slide-over inspector for Students, Classrooms, and Courses.
 * Clicking any student, classroom, or course anywhere in the application opens this drawer
 * with full details (occupancy, seated student lists with seat numbers, personal schedules,
 * SRS rule compliance badges, breadcrumb back-navigation, and direct scoped exports).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { formatExamDayDate } from '../../core/config/settings'
import type { ExamAssignmentDto } from '../../shared/ipcTypes'
import { useDemo, useDisplayedSchedule } from '../demo/DemoProvider'
import { slotLabel } from '../lib/slotLabels'
import { indexStudentExams, summarizeStudentExams } from '../lib/studentSchedule'
import { useAppStore } from '../store/useAppStore'
import { ExportMenuButton } from './ExportMenuButton'
import { useLanguage } from './LanguageProvider'

export type InspectedEntity =
  | { kind: 'student'; id: string }
  | { kind: 'course'; id: string }
  | { kind: 'classroom'; id: string }

interface EntityDetailContextValue {
  openEntity: (entity: InspectedEntity) => void
  closeEntity: () => void
}

const EntityDetailContext = createContext<EntityDetailContextValue>({
  openEntity: () => {},
  closeEntity: () => {},
})

export function useEntityDetail() {
  return useContext(EntityDetailContext)
}

const naturalCompare = new Intl.Collator('en', { numeric: true }).compare

const copyByLang = {
  en: {
    back: 'Back',
    close: 'Close details',
    kindLabel: {
      student: 'Student Details',
      course: 'Course Details',
      classroom: 'Classroom Details',
    },
    noSchedule: 'Generate a schedule to inspect detailed assignments.',
    searchStudents: 'Filter students…',
    seat: 'Seat',
    studentId: 'Student ID',
    course: 'Course',
    classroom: 'Classroom',
    day: 'Day',
    time: 'Time Slot',
    capacity: 'Capacity',
    studentsCount: 'Students',
    examsCount: 'Exams',
    examDays: 'Exam Days',
    utilization: 'Slot Utilization',
    splitCourse: 'Multi-room split',
    singleRoom: 'Single classroom',
    conflictingCourses: 'Conflicting courses',
    assignedClassrooms: 'Assigned Classrooms & Seated Students',
    hostedExams: 'Scheduled Exams & Attendance Rosters',
    personalTimetable: 'Personal Exam Timetable',
    ruleChecks: 'Mandatory Rule Checks',
    allRulesPassed: 'All SRS rules satisfied (SR-01, SR-02, SR-04)',
    noExamsStudent: 'No exams scheduled for this student.',
    noExamsClassroom: 'No exams scheduled in this classroom.',
    noExamsCourse: 'No exam assignment found for this course.',
    exportCourse: 'Export Course Roster',
    exportClassroom: 'Export Classroom Roster',
    exportStudent: 'Export Student Schedule',
    dayNum: (n: string) => `Day ${n}`,
    occupancyText: (seated: string, cap: string) => `${seated} / ${cap}`,
  },
  tr: {
    back: 'Geri',
    close: 'Detayı kapat',
    kindLabel: {
      student: 'Öğrenci Detayları',
      course: 'Ders Detayları',
      classroom: 'Sınıf Detayları',
    },
    noSchedule: 'Ayrıntılı atamaları incelemek için önce bir çizelge oluşturun.',
    searchStudents: 'Öğrenci filtrele…',
    seat: 'Sıra',
    studentId: 'Öğrenci No',
    course: 'Ders',
    classroom: 'Sınıf',
    day: 'Gün',
    time: 'Oturum',
    capacity: 'Kapasite',
    studentsCount: 'Öğrenci',
    examsCount: 'Sınav',
    examDays: 'Sınav Günü',
    utilization: 'Oturum Doluluğu',
    splitCourse: 'Çoklu sınıf bölünmesi',
    singleRoom: 'Tek sınıf',
    conflictingCourses: 'Ortak öğrencili dersler',
    assignedClassrooms: 'Atanan Derslikler ve Sınava Giren Öğrenciler',
    hostedExams: 'Planlanan Sınavlar ve Yoklama Listeleri',
    personalTimetable: 'Kişisel Sınav Programı',
    ruleChecks: 'Zorunlu Kural Kontrolleri',
    allRulesPassed: 'Tüm SRS kuralları sağlandı (SR-01, SR-02, SR-04)',
    noExamsStudent: 'Bu öğrenci için planlanmış sınav yok.',
    noExamsClassroom: 'Bu sınıfta planlanmış sınav yok.',
    noExamsCourse: 'Bu ders için sınav ataması bulunamadı.',
    exportCourse: 'Ders Listesini Dışa Aktar',
    exportClassroom: 'Sınıf Yoklamasını Dışa Aktar',
    exportStudent: 'Öğrenci Programını Dışa Aktar',
    dayNum: (n: string) => `${n}. gün`,
    occupancyText: (seated: string, cap: string) => `${seated} / ${cap}`,
  },
}

export function EntityDetailProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<InspectedEntity[]>([])

  const openEntity = useCallback((entity: InspectedEntity) => {
    setStack((prev) => {
      const top = prev.at(-1)
      if (top && top.kind === entity.kind && top.id === entity.id) return prev
      return [...prev, entity]
    })
  }, [])

  const goBack = useCallback(() => {
    setStack((prev) => prev.slice(0, -1))
  }, [])

  const closeEntity = useCallback(() => {
    setStack([])
  }, [])

  const current = stack.at(-1) ?? null

  return (
    <EntityDetailContext.Provider value={{ openEntity, closeEntity }}>
      {children}
      {current && (
        <EntityDetailDrawer
          key={`${current.kind}:${current.id}`}
          entity={current}
          canGoBack={stack.length > 1}
          onBack={goBack}
          onClose={closeEntity}
          onNavigate={openEntity}
        />
      )}
    </EntityDetailContext.Provider>
  )
}

function EntityDetailDrawer({
  entity,
  canGoBack,
  onBack,
  onClose,
  onNavigate,
}: {
  entity: InspectedEntity
  canGoBack: boolean
  onBack: () => void
  onClose: () => void
  onNavigate: (next: InspectedEntity) => void
}) {
  const { language, numbers } = useLanguage()
  const copy = copyByLang[language]
  const { demo } = useDemo()
  const schedule = useDisplayedSchedule()
  const realClassrooms = useAppStore((state) => state.lastResult?.classrooms)
  const settings = useAppStore((state) => state.settings)
  const [studentFilter, setStudentFilter] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const capacityMap = useMemo(() => {
    const map = new Map<string, number>()
    if (demo) {
      for (const [roomId, cap] of Object.entries(demo.classroomCapacities)) {
        map.set(roomId, cap)
      }
    } else {
      for (const room of realClassrooms ?? []) {
        map.set(room.classroomId, room.capacity)
      }
    }
    return map
  }, [demo, realClassrooms])

  const formatDay = (dayIndex: number) => {
    const base = copy.dayNum(numbers.format(dayIndex + 1))
    const dateStr = formatExamDayDate(
      dayIndex,
      settings.period.startDate,
      settings.period.skipWeekends,
      language,
    )
    return dateStr ? `${base} (${dateStr})` : base
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px] print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`${copy.kindLabel[entity.kind]}: ${entity.id}`}
      data-testid="entity-detail-drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <aside className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[var(--exam-navy)] px-5 py-4 text-white">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wider text-orange-300 uppercase">
              {copy.kindLabel[entity.kind]}
            </p>
            <h2 className="truncate text-xl font-bold">{entity.id}</h2>
          </div>
          <div className="flex items-center gap-2">
            {canGoBack && (
              <button
                type="button"
                className="rounded-lg border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                onClick={onBack}
              >
                ← {copy.back}
              </button>
            )}
            <button
              type="button"
              className="rounded-lg border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              onClick={onClose}
              aria-label={copy.close}
            >
              ✕
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {!schedule ? (
            <p className="exam-muted">{copy.noSchedule}</p>
          ) : entity.kind === 'course' ? (
            <CourseDetailBody
              courseId={entity.id}
              assignments={schedule.assignments}
              capacityMap={capacityMap}
              formatDay={formatDay}
              studentFilter={studentFilter}
              setStudentFilter={setStudentFilter}
              onNavigate={onNavigate}
            />
          ) : entity.kind === 'classroom' ? (
            <ClassroomDetailBody
              classroomId={entity.id}
              assignments={schedule.assignments}
              totalSlots={schedule.daysCount * schedule.slotsPerDay}
              capacity={capacityMap.get(entity.id)}
              formatDay={formatDay}
              studentFilter={studentFilter}
              setStudentFilter={setStudentFilter}
              onNavigate={onNavigate}
            />
          ) : (
            <StudentDetailBody
              studentId={entity.id}
              schedule={schedule}
              formatDay={formatDay}
              onNavigate={onNavigate}
            />
          )}
        </div>
      </aside>
    </div>
  )
}

function OccupancyBar({ seated, capacity }: { seated: number; capacity?: number }) {
  if (!capacity || capacity <= 0) return null
  const pct = Math.min(100, Math.round((seated / capacity) * 100))
  const barColor = seated > capacity ? 'bg-red-600' : pct >= 90 ? 'bg-amber-500' : 'bg-emerald-600'
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-semibold text-slate-600">{pct}%</span>
    </div>
  )
}

function CourseDetailBody({
  courseId,
  assignments,
  capacityMap,
  formatDay,
  studentFilter,
  setStudentFilter,
  onNavigate,
}: {
  courseId: string
  assignments: readonly ExamAssignmentDto[]
  capacityMap: Map<string, number>
  formatDay: (dayIndex: number) => string
  studentFilter: string
  setStudentFilter: (q: string) => void
  onNavigate: (next: InspectedEntity) => void
}) {
  const { language, numbers } = useLanguage()
  const copy = copyByLang[language]
  const parts = useMemo(
    () =>
      assignments
        .filter((a) => a.courseId === courseId)
        .sort((a, b) => naturalCompare(a.classroomId, b.classroomId)),
    [assignments, courseId],
  )
  const totalStudents = parts.reduce((sum, p) => sum + p.studentIds.length, 0)
  const courseStudentSet = useMemo(() => new Set(parts.flatMap((p) => p.studentIds)), [parts])
  const conflictCourseCount = useMemo(() => {
    const conflicts = new Set<string>()
    for (const exam of assignments) {
      if (exam.courseId === courseId) continue
      if (exam.studentIds.some((sid) => courseStudentSet.has(sid))) conflicts.add(exam.courseId)
    }
    return conflicts.size
  }, [assignments, courseId, courseStudentSet])

  if (parts.length === 0) return <p className="exam-muted">{copy.noExamsCourse}</p>

  const first = parts[0]
  const needle = studentFilter.trim().toLowerCase()

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            parts.length > 1
              ? 'bg-orange-100 text-orange-900'
              : 'bg-brand-50 text-[var(--exam-navy)]'
          }`}
        >
          {parts.length > 1 ? `${copy.splitCourse} (${parts.length})` : copy.singleRoom}
        </span>
        <ExportMenuButton
          scope="course"
          targetId={courseId}
          label={copy.exportCourse}
          variant="primary"
        />
      </div>

      <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
        <div>
          <dt className="text-xs text-slate-500">{copy.day}</dt>
          <dd className="text-sm font-semibold text-slate-900">
            {formatDay(first.timeSlot.dayIndex)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{copy.time}</dt>
          <dd className="text-sm font-semibold text-slate-900">
            {slotLabel(first.timeSlot.slotIndex, first.timeSlot.timeLabel, language)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{copy.studentsCount}</dt>
          <dd className="text-sm font-semibold text-slate-900">{numbers.format(totalStudents)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{copy.conflictingCourses}</dt>
          <dd className="text-sm font-semibold text-slate-900">
            {numbers.format(conflictCourseCount)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--exam-navy)]">{copy.assignedClassrooms}</h3>
        <input
          type="search"
          value={studentFilter}
          onChange={(e) => setStudentFilter(e.currentTarget.value)}
          placeholder={copy.searchStudents}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
        />
      </div>

      <div className="grid gap-3">
        {parts.map((part) => {
          const cap = capacityMap.get(part.classroomId)
          const sortedStudents = [...part.studentIds].sort(naturalCompare)
          const shown = needle
            ? sortedStudents.filter((sid) => sid.toLowerCase().includes(needle))
            : sortedStudents
          return (
            <div
              key={`${part.classroomId}-${part.timeSlot.dayIndex}-${part.timeSlot.slotIndex}`}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  className="exam-text-link text-base"
                  onClick={() => onNavigate({ kind: 'classroom', id: part.classroomId })}
                >
                  {part.classroomId}
                </button>
                <span className="text-sm font-semibold text-slate-700">
                  {cap !== undefined
                    ? copy.occupancyText(
                        numbers.format(part.studentIds.length),
                        numbers.format(cap),
                      )
                    : numbers.format(part.studentIds.length)}
                </span>
              </div>
              <OccupancyBar seated={part.studentIds.length} capacity={cap} />
              <div className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-slate-100">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-left text-slate-600">
                    <tr>
                      <th className="w-16 border-b border-slate-200 px-2.5 py-1.5">{copy.seat}</th>
                      <th className="border-b border-slate-200 px-2.5 py-1.5">{copy.studentId}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((sid) => {
                      const seat = sortedStudents.indexOf(sid) + 1
                      return (
                        <tr key={sid} className="border-b border-slate-100 hover:bg-brand-50/50">
                          <td className="px-2.5 py-1.5 font-mono text-slate-500">#{seat}</td>
                          <td className="px-2.5 py-1.5">
                            <button
                              type="button"
                              className="font-medium text-[var(--exam-navy)] underline underline-offset-2 hover:text-[var(--exam-orange)]"
                              onClick={() => onNavigate({ kind: 'student', id: sid })}
                            >
                              {sid}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ClassroomDetailBody({
  classroomId,
  assignments,
  totalSlots,
  capacity,
  formatDay,
  studentFilter,
  setStudentFilter,
  onNavigate,
}: {
  classroomId: string
  assignments: readonly ExamAssignmentDto[]
  totalSlots: number
  capacity?: number
  formatDay: (dayIndex: number) => string
  studentFilter: string
  setStudentFilter: (q: string) => void
  onNavigate: (next: InspectedEntity) => void
}) {
  const { language, numbers } = useLanguage()
  const copy = copyByLang[language]
  const exams = useMemo(
    () =>
      assignments
        .filter((a) => a.classroomId === classroomId)
        .sort(
          (a, b) =>
            a.timeSlot.dayIndex - b.timeSlot.dayIndex ||
            a.timeSlot.slotIndex - b.timeSlot.slotIndex,
        ),
    [assignments, classroomId],
  )
  const utilization = totalSlots > 0 ? Math.round((exams.length / totalSlots) * 100) : 0
  const needle = studentFilter.trim().toLowerCase()

  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        <ExportMenuButton
          scope="classroom"
          targetId={classroomId}
          label={copy.exportClassroom}
          variant="primary"
        />
      </div>

      <dl className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div>
          <dt className="text-xs text-slate-500">{copy.capacity}</dt>
          <dd className="text-base font-bold text-slate-900">
            {capacity !== undefined ? numbers.format(capacity) : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{copy.examsCount}</dt>
          <dd className="text-base font-bold text-slate-900">{numbers.format(exams.length)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{copy.utilization}</dt>
          <dd className="text-base font-bold text-slate-900">{utilization}%</dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--exam-navy)]">{copy.hostedExams}</h3>
        <input
          type="search"
          value={studentFilter}
          onChange={(e) => setStudentFilter(e.currentTarget.value)}
          placeholder={copy.searchStudents}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
        />
      </div>

      {exams.length === 0 ? (
        <p className="exam-muted">{copy.noExamsClassroom}</p>
      ) : (
        <div className="grid gap-3">
          {exams.map((exam) => {
            const sortedStudents = [...exam.studentIds].sort(naturalCompare)
            const shown = needle
              ? sortedStudents.filter((sid) => sid.toLowerCase().includes(needle))
              : sortedStudents
            return (
              <div
                key={`${exam.courseId}-${exam.timeSlot.dayIndex}-${exam.timeSlot.slotIndex}`}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      className="exam-text-link text-base"
                      onClick={() => onNavigate({ kind: 'course', id: exam.courseId })}
                    >
                      {exam.courseId}
                    </button>
                    <p className="text-xs text-slate-600">
                      {formatDay(exam.timeSlot.dayIndex)} ·{' '}
                      {slotLabel(exam.timeSlot.slotIndex, exam.timeSlot.timeLabel, language)}
                    </p>
                  </div>
                  <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-[var(--exam-navy)]">
                    {capacity !== undefined
                      ? copy.occupancyText(
                          numbers.format(exam.studentIds.length),
                          numbers.format(capacity),
                        )
                      : numbers.format(exam.studentIds.length)}
                  </span>
                </div>
                <OccupancyBar seated={exam.studentIds.length} capacity={capacity} />
                <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-slate-100">
                  <table className="w-full border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-left text-slate-600">
                      <tr>
                        <th className="w-16 border-b border-slate-200 px-2.5 py-1.5">
                          {copy.seat}
                        </th>
                        <th className="border-b border-slate-200 px-2.5 py-1.5">
                          {copy.studentId}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((sid) => {
                        const seat = sortedStudents.indexOf(sid) + 1
                        return (
                          <tr key={sid} className="border-b border-slate-100 hover:bg-brand-50/50">
                            <td className="px-2.5 py-1.5 font-mono text-slate-500">#{seat}</td>
                            <td className="px-2.5 py-1.5">
                              <button
                                type="button"
                                className="font-medium text-[var(--exam-navy)] underline underline-offset-2 hover:text-[var(--exam-orange)]"
                                onClick={() => onNavigate({ kind: 'student', id: sid })}
                              >
                                {sid}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function StudentDetailBody({
  studentId,
  schedule,
  formatDay,
  onNavigate,
}: {
  studentId: string
  schedule: NonNullable<ReturnType<typeof useDisplayedSchedule>>
  formatDay: (dayIndex: number) => string
  onNavigate: (next: InspectedEntity) => void
}) {
  const { language, numbers } = useLanguage()
  const copy = copyByLang[language]
  const byStudent = useMemo(() => indexStudentExams(schedule), [schedule])
  const summary = useMemo(
    () => summarizeStudentExams(byStudent.get(studentId) ?? []),
    [byStudent, studentId],
  )

  // Compute seat number per exam assignment
  const seatLookup = useMemo(() => {
    const map = new Map<string, number>()
    for (const exam of schedule.assignments) {
      if (!exam.studentIds.includes(studentId)) continue
      const seat = [...exam.studentIds].sort(naturalCompare).indexOf(studentId) + 1
      map.set(
        `${exam.courseId}|${exam.classroomId}|${exam.timeSlot.dayIndex}|${exam.timeSlot.slotIndex}`,
        seat,
      )
    }
    return map
  }, [schedule, studentId])

  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        <ExportMenuButton
          scope="student"
          targetId={studentId}
          label={copy.exportStudent}
          variant="primary"
        />
      </div>

      <dl className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div>
          <dt className="text-xs text-slate-500">{copy.examsCount}</dt>
          <dd className="text-base font-bold text-slate-900">
            {numbers.format(summary.rows.length)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{copy.examDays}</dt>
          <dd className="text-base font-bold text-slate-900">{numbers.format(summary.dayCount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{copy.ruleChecks}</dt>
          <dd className="text-xs font-semibold">
            {summary.issues.length === 0 ? (
              <span className="text-emerald-700">✓ {copy.allRulesPassed}</span>
            ) : (
              <span className="text-red-700">⚠ {summary.issues.length}</span>
            )}
          </dd>
        </div>
      </dl>

      <h3 className="text-sm font-bold text-[var(--exam-navy)]">{copy.personalTimetable}</h3>

      {summary.rows.length === 0 ? (
        <p className="exam-muted">{copy.noExamsStudent}</p>
      ) : (
        <div className="grid gap-2.5">
          {summary.rows.map((exam) => {
            const seat =
              exam.dayIndex !== null && exam.slotIndex !== null
                ? seatLookup.get(
                    `${exam.courseId}|${exam.classroomId}|${exam.dayIndex}|${exam.slotIndex}`,
                  )
                : undefined
            return (
              <div
                key={exam.key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="grid gap-0.5">
                  <button
                    type="button"
                    className="exam-text-link text-left text-base"
                    onClick={() => onNavigate({ kind: 'course', id: exam.courseId })}
                  >
                    {exam.courseId}
                  </button>
                  <p className="text-xs text-slate-600">
                    {exam.dayIndex !== null ? formatDay(exam.dayIndex) : '—'} ·{' '}
                    {exam.slotIndex !== null
                      ? slotLabel(exam.slotIndex, exam.timeLabel, language)
                      : exam.timeLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="rounded-lg border border-slate-300 bg-brand-50 px-3 py-1 text-xs font-semibold text-[var(--exam-navy)] hover:bg-brand-50/80"
                    onClick={() => onNavigate({ kind: 'classroom', id: exam.classroomId })}
                  >
                    {exam.classroomId}
                  </button>
                  {seat !== undefined && (
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                      {copy.seat} #{seat}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
