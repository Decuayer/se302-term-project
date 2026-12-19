import { DEFAULT_SCHEDULER_CONFIG } from '../../core/config/defaults'
import type { ScheduleDto } from '../../shared/ipcTypes'

export interface StudentExam {
  key: string
  courseId: string
  classroomId: string
  dayIndex: number | null
  slotIndex: number | null
  timeLabel: string
}

type TimingIssueKind = 'dailyLimit' | 'sameSlot' | 'consecutive'

function validIndex(value: number | undefined): number | null {
  return value !== undefined && Number.isInteger(value) && value >= 0 ? value : null
}

export function indexStudentExams(schedule: ScheduleDto | null) {
  const byStudent = new Map<string, StudentExam[]>()

  for (const [index, assignment] of (schedule?.assignments ?? []).entries()) {
    const exam: StudentExam = {
      key: String(index),
      courseId: assignment.courseId?.trim() ?? '',
      classroomId: assignment.classroomId?.trim() ?? '',
      dayIndex: validIndex(assignment.timeSlot?.dayIndex),
      slotIndex: validIndex(assignment.timeSlot?.slotIndex),
      timeLabel: assignment.timeSlot?.timeLabel?.trim() ?? '',
    }

    for (const id of new Set(assignment.studentIds?.map((studentId) => studentId.trim()))) {
      if (!id) continue
      const exams = byStudent.get(id) ?? []
      exams.push(exam)
      byStudent.set(id, exams)
    }
  }

  return byStudent
}

function compareIndex(a: number | null, b: number | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a - b
}

function startTime(exam: StudentExam) {
  const time = exam.timeLabel?.match(/^(\d{1,2}):(\d{2})/)
  return time ? Number(time[1]) * 60 + Number(time[2]) : Number.MAX_SAFE_INTEGER
}
export function summarizeStudentExams(exams: StudentExam[]) {
  const rows = [...exams].sort(
    (a, b) =>
      compareIndex(a.dayIndex, b.dayIndex) ||
      startTime(a) - startTime(b) ||
      compareIndex(a.slotIndex, b.slotIndex),
  )
  const days = new Map<number, { count: number; slots: Map<number, number> }>()
  const issues: { type: TimingIssueKind; dayIndex: number }[] = []
  let incompleteTiming = false
  let incompleteDays = false

  for (const exam of rows) {
    const { dayIndex, slotIndex } = exam
    if (dayIndex === null) {
      incompleteDays = true
      incompleteTiming = true
      continue
    }
    const entry = days.get(dayIndex) ?? { count: 0, slots: new Map<number, number>() }
    entry.count++
    if (slotIndex === null) {
      incompleteTiming = true
    } else {
      entry.slots.set(slotIndex, (entry.slots.get(slotIndex) ?? 0) + 1)
    }
    days.set(dayIndex, entry)
  }

  for (const [dayIndex, { count, slots }] of days) {
    if (count > 2) issues.push({ type: 'dailyLimit', dayIndex })
    if ([...slots.values()].some((count) => count > 1)) {
      issues.push({ type: 'sameSlot', dayIndex })
    }
    if ([...slots.keys()].some((slot) => slots.has(slot + 1))) {
      issues.push({ type: 'consecutive', dayIndex })
    }
  }

  return { rows, dayCount: days.size, incompleteDays, incompleteTiming, issues }
}

/** Rule 2 (SR-01): at most two exams per student per day, from the T-0 scheduler config. */
export const MAX_EXAMS_PER_DAY = DEFAULT_SCHEDULER_CONFIG.maxExamsPerStudentPerDay

/**
 * Summary of one day of a student's calendar (D6-3): how many exams there are, whether the
 * daily limit is exceeded (Rule 2, SR-01), and which empty slots lie between two exams (the
 * breaks required by Rule 1, SR-02). Pass the exams of one day only: gaps never span two days.
 */
export function summarizeDay(exams: StudentExam[]) {
  const usedSlots = exams
    .map((exam) => exam.slotIndex)
    .filter((slot): slot is number => slot !== null)

  const gapSlots: number[] = []
  if (usedSlots.length >= 2) {
    const first = Math.min(...usedSlots)
    const last = Math.max(...usedSlots)
    for (let slot = first + 1; slot < last; slot++) {
      if (!usedSlots.includes(slot)) gapSlots.push(slot)
    }
  }

  return {
    examCount: exams.length,
    overLimit: exams.length > MAX_EXAMS_PER_DAY,
    gapSlots,
  }
}

/**
 * Every student ID the search offers (FR-10, #19): the imported IDs from the run result
 * (`studentIds`, D-07), which include students without exams, plus any ID in the schedule.
 * An older result without `studentIds` therefore still lists the scheduled students.
 * IDs are trimmed, blanks and duplicates dropped, and the list is sorted with `compare`.
 */
export function listStudentIds(
  importedIds: readonly string[],
  byStudent: Map<string, StudentExam[]>,
  compare: (a: string, b: string) => number,
) {
  const ids = new Set(byStudent.keys())
  for (const id of importedIds) {
    const trimmed = id.trim()
    if (trimmed) ids.add(trimmed)
  }
  return [...ids].sort(compare)
}

/** The IDs that contain `query`, ignoring case and surrounding spaces; all IDs for an empty query. */
export function filterStudentIds(ids: readonly string[], query: string): string[] {
  const needle = query.trim().toLowerCase()
  return ids.filter((id) => id.toLowerCase().includes(needle))
}
