import type { ScheduleDto } from '../../shared/ipcTypes'

export interface CourseScheduleRow {
  key: number
  courseCode: string | null
  dayNumber: number | null
  slotNumber: number | null
  timeLabel: string | null
  classroom: string | null
  studentCount: number | null
}

function displayNumber(index: number | undefined): number | null {
  return index !== undefined && Number.isInteger(index) && index >= 0 ? index + 1 : null
}

export function buildCourseSchedule(schedule: ScheduleDto | null) {
  const rows: CourseScheduleRow[] = []
  const examsByCourse = new Map<string, CourseScheduleRow[]>()

  for (const [key, assignment] of (schedule?.assignments ?? []).entries()) {
    const courseCode = assignment.courseId?.trim() || null
    const row: CourseScheduleRow = {
      key,
      courseCode,
      dayNumber: displayNumber(assignment.timeSlot?.dayIndex),
      slotNumber: displayNumber(assignment.timeSlot?.slotIndex),
      timeLabel: assignment.timeSlot?.timeLabel?.trim() || null,
      classroom: assignment.classroomId?.trim() || null,
      studentCount: Array.isArray(assignment.studentIds) ? assignment.studentIds.length : null,
    }
    rows.push(row)

    if (courseCode !== null) {
      const exams = examsByCourse.get(courseCode) ?? []
      exams.push(row)
      examsByCourse.set(courseCode, exams)
    }
  }

  return { rows, examsByCourse }
}
