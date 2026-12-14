/**
 * Performance target of the engine (D4-5): the sample data is scheduled in under 5 seconds.
 * The run uses the real parsers, the real constraint layer and no stand-ins, so this file has
 * no mocks. The 60 s worker timeout (D-05) is based on this target.
 * Owner: Alp Salın - D4-5
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULER_CONFIG } from '../../../src/core/config/defaults'
import { ScheduleConstraintValidator } from '../../../src/core/constraints/ScheduleConstraintValidator'
import { ExamSchedulerEngine } from '../../../src/core/engine/ExamSchedulerEngine'
import { DataStore } from '../../../src/core/store/DataStore'
import { SAMPLE_COUNTS, SAMPLE_FILES } from '../../helpers/sampleData'

const TARGET_MS = 5000
// The import of the four files is not part of the target, so the test as a whole may take longer
// than 5 s on a slow CI runner. Only the measured engine time below decides the result.
const TEST_TIMEOUT_MS = 30_000

describe('performance [D4-5]', () => {
  it(
    'solves the sample data in under 5 seconds',
    () => {
      const store = new DataStore()
      for (const [category, file] of Object.entries(SAMPLE_FILES)) {
        store.importFile(category as keyof typeof SAMPLE_FILES, file)
      }
      expect(store.isReady()).toBe(true)
      const students = store.getStudents()
      const classrooms = store.getClassrooms()

      const startedAt = performance.now()
      const result = new ExamSchedulerEngine({
        students,
        courses: store.getCourses(),
        classrooms,
        daysCount: DEFAULT_SCHEDULER_CONFIG.daysCount,
        slotsPerDay: DEFAULT_SCHEDULER_CONFIG.slotsPerDay,
      }).generateSchedule()
      const wallMs = performance.now() - startedAt

      expect(result.success).toBe(true)
      const schedule = result.schedule!
      expect(new Set(schedule.assignments.map((exam) => exam.courseId)).size).toBe(
        SAMPLE_COUNTS.courses,
      )
      expect(
        new ScheduleConstraintValidator().validateFullSchedule(schedule, students, classrooms),
      ).toEqual([])
      expect(result.stats.elapsedMs).toBeLessThan(TARGET_MS)
      expect(wallMs).toBeLessThan(TARGET_MS)
    },
    TEST_TIMEOUT_MS,
  )
})
