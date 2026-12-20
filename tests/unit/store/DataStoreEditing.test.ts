/**
 * Unit tests for post-import DataStore editing, cascading referential integrity, and CSV round-trip.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { DataStore } from '../../../src/core/store/DataStore'
import { SAMPLE_FILES } from '../../helpers/sampleData'

const tempDir = mkdtempSync(path.join(os.tmpdir(), 'exam-datastore-edit-'))
afterAll(() => rmSync(tempDir, { recursive: true, force: true }))

describe('DataStore post-import editing', () => {
  it('validates enrollments before inserting either side of a new registration', () => {
    const store = new DataStore()
    expect(() =>
      store.mutateDataset({ kind: 'addCourse', courseId: 'ART-3', studentIds: ['missing'] }),
    ).toThrow()
    expect(() =>
      store.mutateDataset({ kind: 'addStudent', studentId: 'A-1', courseIds: ['missing'] }),
    ).toThrow()
    expect(store.getDatasetSnapshot()).toMatchObject({ courses: [], studentIds: [] })
    store.mutateDataset({ kind: 'addStudent', studentId: 'A-1' })
    store.mutateDataset({ kind: 'addCourse', courseId: 'ART-3', studentIds: ['A-1', 'A-1'] })
    store.mutateDataset({ kind: 'addStudent', studentId: 'B-2', courseIds: ['ART-3'] })
    store.mutateDataset({ kind: 'addClassroom', classroomId: 'Main Hall', capacity: 10500 })
    expect(store.isReady()).toBe(true)
    expect(store.getDatasetSnapshot().courses[0].enrolledStudentIds).toEqual(['A-1', 'B-2'])
  })
  it('supports adding, renaming (with cascade), editing capacity, managing enrollments, and deleting', () => {
    const store = new DataStore()

    store.mutateDataset({ kind: 'addStudent', studentId: 'Std_001' })
    store.mutateDataset({ kind: 'addStudent', studentId: 'Std_002' })
    store.mutateDataset({ kind: 'addCourse', courseId: 'SE302' })
    store.mutateDataset({ kind: 'addCourse', courseId: 'CE215' })
    store.mutateDataset({ kind: 'addClassroom', classroomId: 'M101', capacity: 30 })
    store.mutateDataset({
      kind: 'setCourseStudents',
      courseId: 'SE302',
      studentIds: ['Std_001', 'Std_002'],
    })

    expect(store.isReady()).toBe(true)

    // Rename student cascades into attendance lists
    const renamed = store.mutateDataset({
      kind: 'renameStudent',
      oldId: 'Std_001',
      newId: 'Std_101',
    })
    expect(renamed.dataset.studentIds).toEqual(['Std_002', 'Std_101'])
    expect(renamed.dataset.courses.find((c) => c.courseId === 'SE302')?.enrolledStudentIds).toEqual(
      ['Std_002', 'Std_101'],
    )
    expect(store.isReady()).toBe(true)

    // Update classroom ID and capacity
    const updatedRoom = store.mutateDataset({
      kind: 'updateClassroom',
      oldId: 'M101',
      classroomId: 'M201',
      capacity: 60,
    })
    expect(updatedRoom.dataset.classrooms).toEqual([{ classroomId: 'M201', capacity: 60 }])

    // Rename course cascades to attendance
    store.mutateDataset({ kind: 'renameCourse', oldId: 'SE302', newId: 'SE302_NEW' })
    expect(
      store.getDatasetSnapshot().courses.find((c) => c.courseId === 'SE302_NEW')
        ?.enrolledStudentIds,
    ).toEqual(['Std_002', 'Std_101'])

    // Set student courses updates attendance cleanly
    store.mutateDataset({
      kind: 'setStudentCourses',
      studentId: 'Std_002',
      courseIds: ['CE215'],
    })
    expect(
      store.getDatasetSnapshot().courses.find((c) => c.courseId === 'SE302_NEW')
        ?.enrolledStudentIds,
    ).toEqual(['Std_101'])
    expect(
      store.getDatasetSnapshot().courses.find((c) => c.courseId === 'CE215')?.enrolledStudentIds,
    ).toEqual(['Std_002'])

    // Deleting a student removes them from attendance
    store.mutateDataset({ kind: 'deleteStudent', studentId: 'Std_101' })
    expect(
      store.getDatasetSnapshot().courses.find((c) => c.courseId === 'SE302_NEW')
        ?.enrolledStudentIds,
    ).toEqual([])
  })

  it('rejects duplicate IDs, malformed IDs, and invalid capacities', () => {
    const store = new DataStore()
    store.mutateDataset({ kind: 'addStudent', studentId: 'Std_001' })
    expect(() => store.mutateDataset({ kind: 'addStudent', studentId: 'Std_001' })).toThrow(
      /already exists/,
    )
    expect(() => store.mutateDataset({ kind: 'addStudent', studentId: 'Bad ID' })).toThrow(
      /non-empty identifier/,
    )
    expect(() =>
      store.mutateDataset({ kind: 'addClassroom', classroomId: 'R1', capacity: 0 }),
    ).toThrow(/whole number/)
  })

  it('edits imported sample files and round-trips cleanly via serializeToCsvFiles', () => {
    const store = new DataStore()
    store.importFile('students', SAMPLE_FILES.students)
    store.importFile('courses', SAMPLE_FILES.courses)
    store.importFile('classrooms', SAMPLE_FILES.classrooms)
    store.importFile('attendance', SAMPLE_FILES.attendance)
    expect(store.isReady()).toBe(true)

    store.mutateDataset({
      kind: 'updateClassroom',
      oldId: 'Classroom_01',
      classroomId: 'Classroom_01',
      capacity: 55,
    })
    store.mutateDataset({ kind: 'addStudent', studentId: 'Std_ID_999' })

    const files = store.serializeToCsvFiles()
    const reloaded = new DataStore()
    for (const [cat, { fileName, content }] of Object.entries(files)) {
      const target = path.join(tempDir, fileName)
      writeFileSync(target, content, 'utf8')
      reloaded.importFile(cat as 'students' | 'courses' | 'classrooms' | 'attendance', target)
    }

    expect(reloaded.isReady()).toBe(true)
    expect(reloaded.getStudents()).toHaveLength(251)
    expect(reloaded.getClassrooms().find((r) => r.classroomId === 'Classroom_01')?.capacity).toBe(
      55,
    )
  })
})
