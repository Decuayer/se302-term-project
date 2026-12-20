import { describe, it, expect } from 'vitest'
import {
  campusPreset,
  inventoryPlan,
  removeBuilding,
  roomKey,
} from '../../src/renderer/lib/buildings'
import { campusReport, classifyRoom } from '../../src/renderer/lib/campus'
import { summarizeStudentExams } from '../../src/renderer/lib/studentSchedule'

describe('campus display preferences', () => {
  const ids = ['M403', 'ML102', 'MB158', 'CB101', 'C201', 'E608', 'Classroom_01', 'S302', 'ONLINE']
  const rooms = ids.map((classroomId) => ({ classroomId, capacity: 25 }))
  const current = inventoryPlan(rooms, {
    buildings: [],
    rules: { [roomKey('Classroom_01')]: { building: 'Library', floor: 'Ground' } },
  })
  const preset = campusPreset(rooms, current)
  it('keeps the original campus and only assigns matching IDs', () => {
    expect(preset.previous).toEqual(current)
    expect(preset.buildings.map((b) => b.name)).toEqual([
      'A',
      'C',
      'D',
      'E',
      'K',
      'M',
      'GY',
      'TESLA',
      'UYBYO',
    ])
    expect(ids.map((id) => classifyRoom(id, preset.rules).building)).toEqual([
      'M',
      'M',
      'M',
      'C',
      'C',
      'E',
      'other',
      'other',
      'ONLINE',
    ])
    expect(classifyRoom('Classroom_01', current.rules).building).toBe('Library')
    expect(classifyRoom('E608', preset.rules).floor).toBe('6')
  })
  it('keeps total seats, bookings and unassigned rooms on removal', () => {
    const removed = removeBuilding(preset, 'M', rooms)
    const schedule = {
      daysCount: 1,
      slotsPerDay: 1,
      assignments: [
        {
          courseId: 'A',
          studentIds: ['1'],
          classroomId: 'M403',
          timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '09:00' },
        },
      ],
    }
    const report = campusReport(rooms, schedule, 0, 0, undefined, undefined, removed.rules)
    expect(report.stats).toMatchObject({ capacity: 200, total: 8, occupied: 1, assigned: 1 })
    expect(report.buildings.find((b) => b.name === 'other')?.occupied).toBe(1)
    expect(inventoryPlan(rooms, removed).buildings.some((b) => b.name === 'M')).toBe(false)
  })
  it('keeps chronological order and all conflict checks', () => {
    const exams = ['14:00', '09:00', '11:00'].map((timeLabel, i) => ({
      key: String(i),
      courseId: String(i),
      classroomId: 'X',
      dayIndex: 2,
      slotIndex: i ? 1 : 0,
      timeLabel,
    }))
    const { rows, issues } = summarizeStudentExams(exams)
    expect(rows.map((r) => r.timeLabel)).toEqual(['09:00', '11:00', '14:00'])
    expect(issues.map((i) => i.type)).toEqual(['dailyLimit', 'sameSlot', 'consecutive'])
  })
})
