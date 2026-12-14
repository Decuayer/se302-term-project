/**
 * Engine stress tests on generated data (D4-6). Only sizes that finish in about a second run
 * here; the slow sizes are in the benchmark (npm run benchmark, docs/benchmark.md).
 * Owner: Alp Salín - D4-6
 */
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SCHEDULER_CONFIG } from '../../../src/core/config/defaults'
import { ScheduleConstraintValidator } from '../../../src/core/constraints/ScheduleConstraintValidator'
import { ExamSchedulerEngine } from '../../../src/core/engine/ExamSchedulerEngine'
import { DataStore } from '../../../src/core/store/DataStore'
import {
  datasetFiles,
  generateDataset,
  type DatasetOptions,
} from '../../../scripts/generateDataset'

// buildConflictReport (D3-6) is not merged yet, so the failure case uses the stand-in from
// tests/helpers/fakeConstraints.ts. Remove this mock once D3-6 is merged.
vi.mock('../../../src/core/constraints/ConflictReport', async (importOriginal) => {
  const fake = await import('../../helpers/fakeConstraints')
  return {
    ...(await importOriginal<typeof import('../../../src/core/constraints/ConflictReport')>()),
    buildConflictReport: fake.fakeBuildConflictReport,
  }
})

const root = mkdtempSync(path.join(os.tmpdir(), 'exam-stress-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** Generates a data set, imports it like the app does and runs the engine from 5 x 4. */
function run(label: string, options: Omit<DatasetOptions, 'outDir'>) {
  const outDir = path.join(root, label)
  generateDataset({ ...options, outDir })
  const store = new DataStore()
  for (const [category, file] of Object.entries(datasetFiles(outDir))) {
    store.importFile(category as keyof ReturnType<typeof datasetFiles>, file)
  }
  expect(store.isReady()).toBe(true)

  const classrooms = store.getClassrooms()
  const result = new ExamSchedulerEngine({
    students: store.getStudents(),
    courses: store.getCourses(),
    classrooms,
    daysCount: DEFAULT_SCHEDULER_CONFIG.daysCount,
    slotsPerDay: DEFAULT_SCHEDULER_CONFIG.slotsPerDay,
  }).generateSchedule()
  return { store, classrooms, result }
}

describe('engine stress tests [D4-6]', () => {
  it.each([
    [
      'departments',
      {
        students: 800,
        courses: 40,
        classrooms: 15,
        classroomCapacity: 100,
        coursesPerStudent: 4,
        departments: 4,
        seed: 1,
      },
    ],
    [
      'uniform',
      {
        students: 300,
        courses: 24,
        classrooms: 10,
        classroomCapacity: 50,
        coursesPerStudent: 3,
        seed: 2,
      },
    ],
    [
      'split rooms',
      {
        students: 600,
        courses: 30,
        classrooms: 12,
        classroomCapacity: 30,
        coursesPerStudent: 3,
        departments: 3,
        seed: 3,
      },
    ],
  ])('%s: returns a valid schedule with every course placed', (label, options) => {
    const { store, classrooms, result } = run(label, options)

    expect(result.success).toBe(true)
    const schedule = result.schedule!
    const violations = new ScheduleConstraintValidator().validateFullSchedule(
      schedule,
      store.getStudents(),
      classrooms,
    )
    expect(violations).toEqual([])
    expect(new Set(schedule.assignments.map((exam) => exam.courseId)).size).toBe(options.courses)
  })

  it('reports SR-08 instead of an invalid timetable when the data cannot fit', () => {
    // uniform choice over 40 courses: nearly every pair of courses conflicts, and SR-02 lets at
    // most 3 of them share a day, so even 10 days x 6 slots (D-03) is too small
    const { result } = run('too dense', {
      students: 1000,
      courses: 40,
      classrooms: 20,
      classroomCapacity: 100,
      coursesPerStudent: 4,
      seed: 4,
    })

    expect(result.success).toBe(false)
    expect(result.schedule).toBeNull()
    expect(result.conflictReport?.blockedCourseIds.length).toBeGreaterThan(0)
    expect(result.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 10, slotsPerDay: 6 })
  })
})
