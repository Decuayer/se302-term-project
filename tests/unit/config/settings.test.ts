/**
 * Unit tests for configurable algorithm & system settings, lexicographic priority ordering,
 * and SettingsStore disk persistence.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PRIORITY_ORDER, DEFAULT_SCHEDULER_CONFIG } from '../../../src/core/config/defaults'

vi.mock('../../../src/core/constraints/ConflictReport', async (importOriginal) => {
  const fake = await import('../../helpers/fakeConstraints')
  return {
    ...(await importOriginal<typeof import('../../../src/core/constraints/ConflictReport')>()),
    buildConflictReport: fake.fakeBuildConflictReport,
  }
})
import {
  ALGORITHM_PRESETS,
  cloneAppSettings,
  DEFAULT_APP_SETTINGS,
  formatExamDayDate,
  normalizeAppSettings,
  toSchedulerConfig,
} from '../../../src/core/config/settings'
import { ConflictGraph } from '../../../src/core/engine/ConflictGraph'
import { ExamSchedulerEngine } from '../../../src/core/engine/ExamSchedulerEngine'
import { rankCandidates } from '../../../src/core/engine/scoring'
import { Classroom } from '../../../src/core/models/Classroom'
import { Course } from '../../../src/core/models/Course'
import { ExamAssignment } from '../../../src/core/models/ExamAssignment'
import { Schedule } from '../../../src/core/models/Schedule'
import { Student } from '../../../src/core/models/Student'
import { TimeSlot } from '../../../src/core/models/TimeSlot'
import { SettingsStore } from '../../../src/main/settingsStore'

const tempDir = mkdtempSync(path.join(os.tmpdir(), 'exam-settings-test-'))
afterAll(() => rmSync(tempDir, { recursive: true, force: true }))

describe('AppSettings normalization and SchedulerConfig mapping', () => {
  it('fills missing and out-of-range fields with safe T-0 / D-10 defaults', () => {
    const normalized = normalizeAppSettings({
      algorithm: {
        priorityOrder: ['dayBalance', 'invalidCriterion', 'dayBalance'],
        scoringWeights: { dayBalance: 999, classroomUsage: -5 },
      },
      period: { defaultDaysCount: 50, defaultSlotsPerDay: 0, slotLabels: [] },
      relaxation: { maxDaysCount: 100, maxSlotsPerDay: 0 },
      system: { schedulerTimeoutSec: 9999, defaultPageSize: 77 },
      export: { csvDelimiter: '|' },
    })

    // Duplicate & invalid removed, remaining criteria appended
    expect(normalized.algorithm.priorityOrder).toEqual([
      'dayBalance',
      'roomFit',
      'chronological',
      'roomDayBalance',
      'roomPeriodBalance',
    ])
    expect(normalized.algorithm.scoringWeights).toEqual({ dayBalance: 10, classroomUsage: 0 })
    expect(normalized.relaxation.maxDaysCount).toBe(30)
    expect(normalized.relaxation.maxSlotsPerDay).toBe(1)
    expect(normalized.period.defaultDaysCount).toBe(30)
    expect(normalized.period.defaultSlotsPerDay).toBe(1)
    expect(normalized.period.slotLabels).toEqual(DEFAULT_APP_SETTINGS.period.slotLabels)
    expect(normalized.system.schedulerTimeoutSec).toBe(300)
    expect(normalized.system.defaultPageSize).toBe(0)
    expect(normalized.export.csvDelimiter).toBe(',')
  })

  it('always preserves mandatory SR-01 and SR-02 rules in toSchedulerConfig', () => {
    const custom = cloneAppSettings(DEFAULT_APP_SETTINGS)
    custom.relaxation.enabled = false
    const cfg = toSchedulerConfig(custom)
    expect(cfg.maxExamsPerStudentPerDay).toBe(DEFAULT_SCHEDULER_CONFIG.maxExamsPerStudentPerDay)
    expect(cfg.minSlotGapPerStudent).toBe(DEFAULT_SCHEDULER_CONFIG.minSlotGapPerStudent)
    expect(cfg.allowRelaxation).toBe(false)
    expect(cfg.relaxation.order).toEqual([])
  })

  it('computes calendar dates skipping weekends when configured', () => {
    // 2026-12-18 is a Friday -> dayIndex 1 skips Sat 19 & Sun 20 -> Mon 21 Dec 2026
    const friday = formatExamDayDate(0, '2026-12-18', true, 'en')
    const monday = formatExamDayDate(1, '2026-12-18', true, 'en')
    const saturday = formatExamDayDate(1, '2026-12-18', false, 'en')
    expect(friday).toContain('18')
    expect(monday).toContain('21')
    expect(saturday).toContain('19')
    expect(formatExamDayDate(0, null, true, 'en')).toBeNull()
  })
})

describe('Configurable lexicographic priority order and heuristics', () => {
  it('changes candidate ordering when priorityOrder puts dayBalance before roomFit', () => {
    const smallRoom = new Classroom('Small_40', 40)
    const bigRoom = new Classroom('Big_80', 80)
    // Day 0 already has 1 exam; Day 1 has 0 exams
    const schedule = new Schedule(2, 4, [
      new ExamAssignment('Existing', 'Other', new TimeSlot(0, 0, ''), []),
    ])
    const candidates = [
      { timeSlot: new TimeSlot(0, 2, ''), classrooms: [smallRoom] },
      { timeSlot: new TimeSlot(1, 0, ''), classrooms: [bigRoom] },
    ]

    // Default D-10 (roomFit first): chooses Small_40 on Day 0
    const d10 = rankCandidates(candidates, schedule, {
      ...DEFAULT_SCHEDULER_CONFIG,
      priorityOrder: DEFAULT_PRIORITY_ORDER,
    })
    expect(d10[0].classrooms[0].classroomId).toBe('Small_40')

    // Custom order (dayBalance first): chooses Big_80 on lighter Day 1
    const dayFirst = rankCandidates(candidates, schedule, {
      ...DEFAULT_SCHEDULER_CONFIG,
      priorityOrder: [
        'dayBalance',
        'roomFit',
        'chronological',
        'roomDayBalance',
        'roomPeriodBalance',
      ],
    })
    expect(dayFirst[0].classrooms[0].classroomId).toBe('Big_80')
  })

  it('reuses already-used rooms when roomStrategy is minimizeRooms', () => {
    const rooms = [new Classroom('R1', 40), new Classroom('R2', 40)]
    const courses = ['C1', 'C2'].map((id) => new Course(id, id, ['S1']))
    const students = [new Student('S1', ['C1', 'C2'])]

    const settings = cloneAppSettings(DEFAULT_APP_SETTINGS)
    settings.algorithm = { ...settings.algorithm, ...ALGORITHM_PRESETS.minimizeRooms }
    const res = new ExamSchedulerEngine({
      students,
      courses,
      classrooms: rooms,
      daysCount: 2,
      slotsPerDay: 4,
      config: toSchedulerConfig(settings),
    }).generateSchedule()

    expect(res.success).toBe(true)
    const usedRooms = new Set(res.schedule!.assignments.map((a) => a.classroomId))
    expect(usedRooms.size).toBe(1)
  })

  it('honors slotPreference = latest and ConflictGraph courseOrdering strategies', () => {
    const graph = new ConflictGraph([
      new Course('C_SMALL_CONFLICT', 'C_SMALL_CONFLICT', ['S1']),
      new Course('C_BIG_ALONE', 'C_BIG_ALONE', ['S2', 'S3', 'S4', 'S5']),
      new Course('C_A', 'C_A', ['S1']),
    ])
    graph.build()
    expect(graph.getOrderedCourses('sizeThenDegree')[0].courseId).toBe('C_BIG_ALONE')
    expect(graph.getOrderedCourses('codeAsc')[0].courseId).toBe('C_A')

    const r1 = new Classroom('R1', 40)
    const ranked = rankCandidates(
      [
        { timeSlot: new TimeSlot(0, 0, ''), classrooms: [r1] },
        { timeSlot: new TimeSlot(1, 3, ''), classrooms: [r1] },
      ],
      new Schedule(2, 4),
      { ...DEFAULT_SCHEDULER_CONFIG, slotPreference: 'latest' },
    )
    expect(ranked[0].timeSlot.dayIndex).toBe(1)
    expect(ranked[0].timeSlot.slotIndex).toBe(3)
  })

  it('does not relax period when allowRelaxation is false', () => {
    const rooms = [new Classroom('R1', 40)]
    const courses = ['C1', 'C2', 'C3'].map((id) => new Course(id, id, ['S1']))
    const students = [new Student('S1', ['C1', 'C2', 'C3'])]
    const res = new ExamSchedulerEngine({
      students,
      courses,
      classrooms: rooms,
      daysCount: 1,
      slotsPerDay: 4,
      config: { ...DEFAULT_SCHEDULER_CONFIG, allowRelaxation: false },
    }).generateSchedule()

    expect(res.success).toBe(false)
    expect(res.relaxationsApplied).toEqual([])
  })
})

describe('SettingsStore persistence', () => {
  it('persists saved settings to disk, reloads them, resets, and handles corrupt JSON', () => {
    const file = path.join(tempDir, 'settings.json')
    const store = new SettingsStore(file)
    expect(store.get()).toEqual(DEFAULT_APP_SETTINGS)

    const updated = cloneAppSettings(DEFAULT_APP_SETTINGS)
    updated.algorithm.roomStrategy = 'minimizeRooms'
    updated.system.schedulerTimeoutSec = 120
    store.save(updated)

    const reloaded = new SettingsStore(file)
    expect(reloaded.get().algorithm.roomStrategy).toBe('minimizeRooms')
    expect(reloaded.get().system.schedulerTimeoutSec).toBe(120)

    reloaded.reset()
    expect(new SettingsStore(file).get()).toEqual(DEFAULT_APP_SETTINGS)

    writeFileSync(file, '{not valid json', 'utf8')
    expect(new SettingsStore(file).get()).toEqual(DEFAULT_APP_SETTINGS)
  })
})
