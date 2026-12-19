import { getSlotLabel } from '../../core/config/defaults'
import type { ExamAssignmentDto, ScheduleDto } from '../../shared/ipcTypes'

export interface DailySlotRow {
  slotIndex: number
  /** The label the exams carry, or the D-02 default for a slot that no exam uses (#52). */
  timeLabel: string
}

export interface DailyScheduleIndex {
  rows: DailySlotRow[]
  assignmentsByCell: Map<string, ExamAssignmentDto[]>
}

export function dailyCellKey(dayIndex: number, slotIndex: number) {
  return `${dayIndex}:${slotIndex}`
}

export function indexDailySchedule(schedule: ScheduleDto): DailyScheduleIndex {
  const timeLabels = new Map<number, string>()
  const assignmentsByCell = new Map<string, ExamAssignmentDto[]>()

  for (const assignment of schedule.assignments) {
    const { dayIndex, slotIndex, timeLabel } = assignment.timeSlot
    if (dayIndex < 0 || dayIndex >= schedule.daysCount) continue
    if (slotIndex < 0 || slotIndex >= schedule.slotsPerDay) continue

    const trimmedLabel = timeLabel.trim()
    if (trimmedLabel && !timeLabels.has(slotIndex)) timeLabels.set(slotIndex, trimmedLabel)

    const key = dailyCellKey(dayIndex, slotIndex)
    const cell = assignmentsByCell.get(key) ?? []
    cell.push(assignment)
    assignmentsByCell.set(key, cell)
  }

  return {
    rows: Array.from({ length: schedule.slotsPerDay }, (_, slotIndex) => ({
      slotIndex,
      timeLabel: timeLabels.get(slotIndex) ?? getSlotLabel(slotIndex, schedule.period?.slotLabels),
    })),
    assignmentsByCell,
  }
}
