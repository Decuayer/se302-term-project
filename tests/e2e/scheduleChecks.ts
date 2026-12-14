/**
 * Independent checks of a generated schedule for the E2E tests (SRS Section 7). They read the
 * schedule the app returned and do not reuse the app's own validator, so a bug there cannot
 * hide a broken timetable.
 * Owner: Utku Durmaz - D6-6
 */
import type { ScheduleDto, SchedulerRunResponse } from '../../src/shared/ipcTypes'

/** "<student> has <n> exams on day <d>" for every student with more than two exams on a day. */
export function studentsOverDailyLimit(schedule: ScheduleDto, limit = 2): string[] {
  const perDay = new Map<string, Set<string>>()
  for (const exam of schedule.assignments) {
    for (const student of exam.studentIds) {
      const key = `${student}|${exam.timeSlot.dayIndex}`
      const courses = perDay.get(key) ?? new Set<string>()
      courses.add(exam.courseId)
      perDay.set(key, courses)
    }
  }
  return [...perDay]
    .filter(([, courses]) => courses.size > limit)
    .map(([key, courses]) => {
      const [student, day] = key.split('|')
      return `${student} has ${courses.size} exams on day ${Number(day) + 1}`
    })
}

/**
 * Students with two exams of different courses in the same slot or in adjacent slots of the
 * same day (SR-02, SR-04; D-02 counts slot indexes, not clock times).
 */
export function studentsInSameOrAdjacentSlots(schedule: ScheduleDto): string[] {
  const slots = new Map<string, { courseId: string; dayIndex: number; slotIndex: number }[]>()
  for (const exam of schedule.assignments) {
    for (const student of exam.studentIds) {
      const list = slots.get(student) ?? []
      list.push({ courseId: exam.courseId, ...exam.timeSlot })
      slots.set(student, list)
    }
  }
  const problems: string[] = []
  for (const [student, list] of slots) {
    for (const [i, a] of list.entries()) {
      for (const b of list.slice(i + 1)) {
        if (a.courseId === b.courseId || a.dayIndex !== b.dayIndex) continue
        if (Math.abs(a.slotIndex - b.slotIndex) <= 1) {
          problems.push(`${student}: ${a.courseId} and ${b.courseId} on day ${a.dayIndex + 1}`)
        }
      }
    }
  }
  return problems
}

/** Classrooms holding more students than their capacity, or two exams in the same slot. */
export function classroomProblems(result: SchedulerRunResponse): string[] {
  const capacity = new Map(result.classrooms.map((room) => [room.classroomId, room.capacity]))
  const used = new Map<string, string>()
  const problems: string[] = []
  for (const exam of result.schedule?.assignments ?? []) {
    const seats = capacity.get(exam.classroomId)
    if (seats === undefined) problems.push(`${exam.classroomId} is not an imported classroom`)
    else if (exam.studentIds.length > seats) {
      problems.push(
        `${exam.courseId} seats ${exam.studentIds.length} in ${exam.classroomId} (${seats})`,
      )
    }
    const key = `${exam.classroomId}|${exam.timeSlot.dayIndex}|${exam.timeSlot.slotIndex}`
    const other = used.get(key)
    if (other !== undefined && other !== exam.courseId) {
      problems.push(`${exam.classroomId} holds ${other} and ${exam.courseId} in one slot`)
    }
    used.set(key, exam.courseId)
  }
  return problems
}
