/**
 * Unit tests for the synthetic dataset generator.
 * Owner: Alp Salın - D4-6
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { DataStore } from '../../../src/core/store/DataStore'
import {
  datasetFiles,
  DEFAULT_DATASET_OPTIONS,
  generateDataset,
  parseDatasetArgs,
  type DatasetOptions,
} from '../../../scripts/generateDataset'

const tempDirs: string[] = []

/** Generates a small set into a fresh temporary folder and returns that folder. */
function generate(overrides: Partial<DatasetOptions> = {}): string {
  const outDir = mkdtempSync(path.join(os.tmpdir(), 'exam-dataset-'))
  tempDirs.push(outDir)
  generateDataset({
    students: 120,
    courses: 12,
    classrooms: 5,
    classroomCapacity: 60,
    coursesPerStudent: 3,
    seed: 7,
    ...overrides,
    outDir,
  })
  return outDir
}

function importAll(outDir: string): DataStore {
  const store = new DataStore()
  for (const [category, file] of Object.entries(datasetFiles(outDir))) {
    store.importFile(category as keyof ReturnType<typeof datasetFiles>, file)
  }
  return store
}

function read(outDir: string, file: keyof ReturnType<typeof datasetFiles>): string {
  return readFileSync(datasetFiles(outDir)[file], 'utf8')
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('generateDataset [D4-6]', () => {
  it('writes files that the import accepts and validates without errors', () => {
    const store = importAll(generate())
    const status = store.getStatus()

    for (const state of Object.values(status)) {
      expect(state.status).toBe('accepted')
      // no errors and no warnings either, exactly like the sample files
      expect(state.issues).toEqual([])
    }
    expect(store.isReady()).toBe(true)
    expect(status.students.recordCount).toBe(120)
    expect(status.courses.recordCount).toBe(12)
    expect(status.classrooms.recordCount).toBe(5)
    expect(status.attendance.recordCount).toBe(12)
  })

  it('also produces a valid set with departments', () => {
    const store = importAll(generate({ departments: 3 }))

    expect(store.isReady()).toBe(true)
  })

  it('uses exactly the formats of data/', () => {
    const outDir = generate()

    expect(read(outDir, 'students').split('\r\n').slice(0, 2)).toEqual([
      'ALL OF THE STUDENTS IN THE SYSTEM',
      'Std_ID_001',
    ])
    expect(read(outDir, 'courses').split('\r\n').slice(0, 2)).toEqual([
      'ALL OF THE COURSES IN THE SYSTEM',
      'CourseCode_01',
    ])
    expect(read(outDir, 'classrooms').split('\r\n').slice(0, 2)).toEqual([
      'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM',
      'Classroom_01;60',
    ])
    const attendance = read(outDir, 'attendance').split('\r\n')
    expect(attendance[0]).toBe('CourseCode_01')
    expect(attendance[1]).toMatch(/^\['Std_ID_\d{3}'(, 'Std_ID_\d{3}')*\]$/)
    expect(attendance[2]).toBe('')
    expect(attendance[3]).toBe('CourseCode_02')
  })

  it('gives every student the requested number of different courses', () => {
    const store = importAll(generate())
    store.linkEnrollments()

    for (const student of store.getStudents()) {
      expect(new Set(student.enrolledCourseIds).size).toBe(3)
    }
    expect(store.getCourses().every((course) => course.registeredCount > 0)).toBe(true)
  })

  it('keeps every student inside one department', () => {
    const store = importAll(generate({ departments: 3 }))
    store.linkEnrollments()

    // 12 courses in 3 departments: CourseCode_01-04, 05-08, 09-12
    const department = (courseId: string) => Math.floor((Number(courseId.slice(-2)) - 1) / 4)
    for (const student of store.getStudents()) {
      expect(new Set(student.enrolledCourseIds.map(department)).size).toBe(1)
    }
  })

  it('is reproducible: the same options give the same files', () => {
    const first = generate()
    const second = generate()
    const other = generate({ seed: 8 })

    for (const file of ['students', 'courses', 'classrooms', 'attendance'] as const) {
      expect(read(second, file)).toBe(read(first, file))
    }
    expect(read(other, 'attendance')).not.toBe(read(first, 'attendance'))
  })

  it('pads identifiers to the width of the largest number', () => {
    const outDir = generate({ students: 1200, courses: 120, coursesPerStudent: 2 })

    expect(read(outDir, 'students').split('\r\n')[1]).toBe('Std_ID_0001')
    expect(read(outDir, 'courses').split('\r\n')[1]).toBe('CourseCode_001')
  })

  it('rejects impossible options', () => {
    expect(() => generate({ students: 0 })).toThrow(RangeError)
    expect(() => generate({ coursesPerStudent: 13 })).toThrow(/cannot exceed/)
    expect(() => generate({ departments: 5 })).toThrow(/smallest department/)
    expect(() => generate({ departments: 13 })).toThrow(/departments/)
  })
})

describe('parseDatasetArgs [D4-6]', () => {
  it('reads every option and keeps the defaults for the others', () => {
    expect(
      parseDatasetArgs([
        '--students',
        '2000',
        '--courses',
        '120',
        '--classrooms',
        '40',
        '--departments',
        '12',
        '--out',
        'tmp/large',
      ]),
    ).toEqual({
      ...DEFAULT_DATASET_OPTIONS,
      students: 2000,
      courses: 120,
      classrooms: 40,
      departments: 12,
      outDir: 'tmp/large',
    })
    expect(parseDatasetArgs([])).toEqual(DEFAULT_DATASET_OPTIONS)
  })

  it('reports unknown options and invalid values', () => {
    expect(() => parseDatasetArgs(['--rooms', '4'])).toThrow(/Unknown option --rooms/)
    expect(() => parseDatasetArgs(['--students', '-5'])).toThrow(/positive integer/)
    expect(() => parseDatasetArgs(['--students', '2.5'])).toThrow(/positive integer/)
    expect(() => parseDatasetArgs(['--students'])).toThrow(/Missing value/)
  })
})
