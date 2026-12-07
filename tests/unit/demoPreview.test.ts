import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'
import fixtures from '../../src/renderer/demo/fixtures.json'
import { createDemoState, demoIsReady, updateDemoState } from '../../src/renderer/demo/model'
import { SAMPLE_FILES } from '../helpers/sampleData'

function sampleLines(file: string) {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

describe('Demo preview fixtures', () => {
  it('uses repository sample names, counts, room IDs, and course enrollments', () => {
    const students = new Set(sampleLines(SAMPLE_FILES.students).slice(1))
    const courses = sampleLines(SAMPLE_FILES.courses).slice(1)
    const classrooms = sampleLines(SAMPLE_FILES.classrooms)
      .slice(1)
      .map((line) => line.split(';')[0])
    const attendance = sampleLines(SAMPLE_FILES.attendance)
    const enrollments = new Map<string, string[]>()
    for (let index = 0; index < attendance.length; index += 2) {
      enrollments.set(
        attendance[index],
        [...attendance[index + 1].matchAll(/'([^']+)'/g)].map((match) => match[1]),
      )
    }

    expect(fixtures.files).toEqual({
      students: { fileName: basename(SAMPLE_FILES.students), recordCount: students.size },
      courses: { fileName: basename(SAMPLE_FILES.courses), recordCount: courses.length },
      classrooms: { fileName: basename(SAMPLE_FILES.classrooms), recordCount: classrooms.length },
      attendance: { fileName: basename(SAMPLE_FILES.attendance), recordCount: enrollments.size },
    })
    expect(fixtures.schedule.assignments.map((exam) => exam.courseId)).toEqual(courses)
    for (const exam of fixtures.schedule.assignments) {
      expect(classrooms).toContain(exam.classroomId)
      expect(exam.studentIds).toEqual(enrollments.get(exam.courseId))
      expect(exam.studentIds.every((id) => students.has(id))).toBe(true)
    }
  })

  it('provides all nine states with results only in the appropriate outcome', () => {
    const empty = createDemoState(fixtures, 'empty')
    expect(Object.values(empty.importStatus).every((file) => file.status === 'missing')).toBe(true)
    const selected = createDemoState(fixtures, 'selected')
    expect(Object.values(selected.importStatus).every((file) => file.status === 'selected')).toBe(
      true,
    )
    expect(selected.importing).toBe(false)
    expect(createDemoState(fixtures, 'importing').importing).toBe(true)
    const imported = createDemoState(fixtures, 'imported')
    expect(imported.importStatus.students.status).toBe('accepted')
    expect(demoIsReady(imported)).toBe(false)
    const invalid = createDemoState(fixtures, 'invalid')
    expect(invalid.importStatus.classrooms.issues[0]).toMatchObject({
      severity: 'error',
      lineNumber: 2,
    })
    expect(demoIsReady(invalid)).toBe(false)
    expect(demoIsReady(createDemoState(fixtures, 'ready'))).toBe(true)
    const running = createDemoState(fixtures, 'scheduling')
    expect(running.progress).toMatchObject({ phase: 'searching', percent: 45 })
    expect(running.schedule).toBeNull()
    const generated = createDemoState(fixtures, 'generated')
    expect(generated.lastResult?.schedule).toBe(generated.schedule)
    expect(generated.schedule?.assignments).toEqual(fixtures.schedule.assignments)
    const failed = createDemoState(fixtures, 'failed')
    expect(failed.lastResult?.success).toBe(false)
    expect(failed.schedule).toBeNull()
  })

  it('replaces invalid data, requires validation, and clears results on removal', () => {
    const invalid = createDemoState(fixtures, 'invalid')
    expect(updateDemoState(invalid, { type: 'startSchedule' }, fixtures)).toBe(invalid)
    const selected = updateDemoState(invalid, { type: 'select', category: 'classrooms' }, fixtures)
    expect(selected.importStatus.classrooms.status).toBe('selected')
    expect(selected.importStatus.classrooms.issues).toEqual([])
    const importing = updateDemoState(selected, { type: 'beginImport' }, fixtures)
    expect(importing.importing).toBe(true)
    const ready = updateDemoState(importing, { type: 'finishImport' }, fixtures)
    expect(demoIsReady(ready)).toBe(true)
    const running = updateDemoState(ready, { type: 'startSchedule' }, fixtures)
    const generated = updateDemoState(running, { type: 'finishSchedule', success: true }, fixtures)
    const removed = updateDemoState(generated, { type: 'remove', category: 'classrooms' }, fixtures)
    expect(removed.importStatus.classrooms.status).toBe('missing')
    expect(removed.lastResult).toBeNull()
    expect(removed.schedule).toBeNull()
    expect(invalid.importStatus.classrooms.status).toBe('rejected')
  })

  it('preserves canned placements with expanded dimensions and supports cancellation', () => {
    const ready = createDemoState(fixtures, 'ready')
    expect(updateDemoState(ready, { type: 'period', daysCount: 0, slotsPerDay: 4 }, fixtures)).toBe(
      ready,
    )
    const period = updateDemoState(
      ready,
      { type: 'period', daysCount: 8, slotsPerDay: 1 },
      fixtures,
    )
    const running = updateDemoState(period, { type: 'startSchedule' }, fixtures)
    const generated = updateDemoState(running, { type: 'finishSchedule', success: true }, fixtures)
    expect(generated.schedule).toMatchObject({
      daysCount: 8,
      slotsPerDay: 4,
      assignments: fixtures.schedule.assignments,
    })
    expect(generated.lastResult?.relaxationsApplied).toHaveLength(3)
    const cancelled = updateDemoState(running, { type: 'cancelSchedule' }, fixtures)
    expect(cancelled.progress.phase).toBe('cancelled')
    expect(cancelled.schedule).toBeNull()
    expect(updateDemoState(cancelled, { type: 'finishSchedule', success: true }, fixtures)).toBe(
      cancelled,
    )
  })
})
