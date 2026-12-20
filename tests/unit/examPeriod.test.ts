import { describe, expect, it } from 'vitest'
import {
  configuredTime,
  examDates,
  initialPeriod,
  scheduleDate,
} from '../../src/core/config/examPeriod'
import { parseSchedulerRunArgs } from '../../src/main/ipc/validators'
import { scheduleFromDto } from '../../src/main/ipc/scheduleMapping'
import { ExportService } from '../../src/core/export/ExportService'

describe('dated schedules', () => {
  const range = { start: '2026-12-31', end: '2027-01-04', skipWeekends: true }
  const period = { ...range, dates: examDates(range), slotLabels: ['08:15–10:30'] }
  const schedule = scheduleFromDto({
    daysCount: 3,
    slotsPerDay: 1,
    period,
    assignments: [
      {
        courseId: 'C1',
        classroomId: 'R1',
        studentIds: ['S1'],
        timeSlot: { dayIndex: 1, slotIndex: 0, timeLabel: period.slotLabels[0] },
      },
    ],
  })
  it('counts inclusive ranges across months, leap years and weekends', () => {
    expect(period.dates).toEqual(['2026-12-31', '2027-01-01', '2027-01-04'])
    expect(
      initialPeriod({ startDate: range.start, defaultDaysCount: 3, skipWeekends: true }),
    ).toEqual(range)
    expect(examDates({ start: '2028-02-28', end: '2028-03-01', skipWeekends: false })).toHaveLength(
      3,
    )
    expect(examDates({ start: '2026-12-07', end: '2026-12-19', skipWeekends: false })).toHaveLength(
      13,
    )
    expect(examDates({ ...range, start: range.end })).toHaveLength(1)
  })
  it('rejects invalid dates, unsupported spans, empty weeks and inconsistent IPC counts', () => {
    for (const start of ['2026-02-29', '2027-01-05', '2026-01-01', ''])
      expect(examDates({ ...range, start })).toEqual([])
    expect(examDates({ ...range, start: '2027-01-02', end: '2027-01-03' })).toEqual([])
    expect(() => parseSchedulerRunArgs([{ period: range, daysCount: 5, slotsPerDay: 1 }])).toThrow()
    expect(configuredTime('Extra slot 5')).toBe(false)
    expect(configuredTime('25:00')).toBe(false)
    expect(configuredTime(period.slotLabels[0])).toBe(true)
  })
  it('uses the same zero-based dates in both languages and every export scope', () => {
    expect(scheduleDate(schedule, 0, 'en', 'full')).toBe('31 December 2026, Thursday')
    expect(scheduleDate(schedule, 2, 'tr', 'full')).toBe('4 Ocak 2027, Pazartesi')
    expect(scheduleDate(schedule, 3, 'en')).toBe('—')
    expect(schedule.toDto().period).toEqual(period)
    const service = new ExportService()
    for (const scope of [
      'students',
      'classrooms',
      'courses',
      'daily',
      'rosters',
      'full',
    ] as const) {
      const tables = service.buildScopedTables(schedule, { scope, language: 'tr' })
      expect(JSON.stringify(tables)).toContain('1 Oca 2027')
      expect(service.buildScopedPrintableHtml(schedule, { scope, language: 'en' })).toContain(
        '1 Jan 2027',
      )
    }
  })
})
