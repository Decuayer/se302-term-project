/**
 * @file generateDataset.ts
 * @module scripts
 *
 * Responsibility: Generates synthetic input files in the same four formats as data/
 * for stress tests and benchmarks.
 * Usage: npm run dataset:generate -- --students 2000 --courses 120 --classrooms 40 --out tmp/large
 * Options: --students, --courses, --classrooms, --capacity, --courses-per-student, --departments,
 * --seed, --out
 * (all optional; the defaults match the size of the sample data). Run with --help for details.
 *
 * The output folder should stay under tmp/, which is ignored by git: generated files are never
 * committed.
 *
 * Owner: Alp Salın (CSP Engine) - D4-6
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export interface DatasetOptions {
  students: number
  courses: number
  classrooms: number
  classroomCapacity: number
  coursesPerStudent: number
  outDir: string
  /** Seed of the random generator; the same options always give the same files. Default 1. */
  seed?: number
  /**
   * Number of departments. Courses are split evenly into departments and every student takes
   * courses of one department only, as at a real university. Default 1: any course, chosen
   * uniformly, which makes nearly every pair of courses conflict.
   */
  departments?: number
}

/** Names of the four generated files, in the same roles as the files in data/. */
export const DATASET_FILE_NAMES = {
  students: 'AllStudents.csv',
  courses: 'AllCourses.csv',
  classrooms: 'AllClassroomsAndTheirCapacities.csv',
  attendance: 'AllAttendanceLists.csv',
} as const

/** Same size as the sample data in data/. */
export const DEFAULT_DATASET_OPTIONS: DatasetOptions = {
  students: 250,
  courses: 20,
  classrooms: 10,
  classroomCapacity: 40,
  coursesPerStudent: 3,
  outDir: path.join('tmp', 'dataset'),
  seed: 1,
  departments: 1,
}

/** The sample files use Windows line endings. */
const EOL = '\r\n'

export function generateDataset(options: DatasetOptions): void {
  validateOptions(options)
  const random = mulberry32(options.seed ?? 1)

  const studentIds = numberedIds('Std_ID_', options.students, 3)
  const courseIds = numberedIds('CourseCode_', options.courses, 2)
  const classroomIds = numberedIds('Classroom_', options.classrooms, 2)

  // Student i belongs to department i mod departments and takes coursesPerStudent different
  // courses of it. Their first course cycles through the department's courses, so no course is
  // left without students when there are enough students.
  const departments = departmentRanges(options.courses, options.departments ?? 1)
  const enrolled = courseIds.map(() => [] as string[])
  studentIds.forEach((studentId, i) => {
    const { first, size } = departments[i % departments.length]
    const turn = Math.floor(i / departments.length)
    const chosen = new Set<number>([first + (turn % size)])
    while (chosen.size < options.coursesPerStudent) {
      chosen.add(first + Math.floor(random() * size))
    }
    for (const course of [...chosen].sort((a, b) => a - b)) enrolled[course].push(studentId)
  })
  // keep each list in student order, like the sample data's sorted IDs
  for (const list of enrolled) list.sort()

  mkdirSync(options.outDir, { recursive: true })
  const write = (name: string, lines: string[]): void => {
    writeFileSync(path.join(options.outDir, name), lines.join(EOL), 'utf8')
  }

  write(DATASET_FILE_NAMES.students, ['ALL OF THE STUDENTS IN THE SYSTEM', ...studentIds])
  write(DATASET_FILE_NAMES.courses, ['ALL OF THE COURSES IN THE SYSTEM', ...courseIds])
  write(DATASET_FILE_NAMES.classrooms, [
    'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM',
    ...classroomIds.map((id) => `${id};${options.classroomCapacity}`),
    '',
  ])
  write(
    DATASET_FILE_NAMES.attendance,
    courseIds.flatMap((courseId, i) => [
      courseId,
      `[${enrolled[i].map((id) => `'${id}'`).join(', ')}]`,
      '',
    ]),
  )
}

/** Absolute paths of the four files written by generateDataset into `outDir`. */
export function datasetFiles(outDir: string): Record<keyof typeof DATASET_FILE_NAMES, string> {
  const resolve = (name: string): string => path.resolve(outDir, name)
  return {
    students: resolve(DATASET_FILE_NAMES.students),
    courses: resolve(DATASET_FILE_NAMES.courses),
    classrooms: resolve(DATASET_FILE_NAMES.classrooms),
    attendance: resolve(DATASET_FILE_NAMES.attendance),
  }
}

/**
 * Reads generator options from command-line arguments such as
 * `--students 2000 --courses 120 --out tmp/large`; missing options keep their defaults.
 * @throws Error for an unknown option or a value that is not a positive integer
 */
export function parseDatasetArgs(args: string[]): DatasetOptions {
  const options: DatasetOptions = { ...DEFAULT_DATASET_OPTIONS }
  const numeric: Record<string, Exclude<keyof DatasetOptions, 'outDir'>> = {
    '--students': 'students',
    '--courses': 'courses',
    '--classrooms': 'classrooms',
    '--capacity': 'classroomCapacity',
    '--courses-per-student': 'coursesPerStudent',
    '--seed': 'seed',
    '--departments': 'departments',
  }
  for (let i = 0; i < args.length; i += 2) {
    const [name, value] = [args[i], args[i + 1]]
    if (value === undefined) throw new Error(`Missing value for ${name}.`)
    if (name === '--out') {
      options.outDir = value
    } else if (name in numeric) {
      const parsed = Number(value)
      if (!/^\d+$/.test(value) || parsed <= 0) {
        throw new Error(`${name} must be a positive integer, found "${value}".`)
      }
      options[numeric[name]] = parsed
    } else {
      throw new Error(`Unknown option ${name}. Run with --help to list the options.`)
    }
  }
  return options
}

function validateOptions(options: DatasetOptions): void {
  const counts: [string, number][] = [
    ['students', options.students],
    ['courses', options.courses],
    ['classrooms', options.classrooms],
    ['classroomCapacity', options.classroomCapacity],
    ['coursesPerStudent', options.coursesPerStudent],
  ]
  for (const [name, value] of counts) {
    if (!Number.isInteger(value) || value <= 0) {
      throw new RangeError(`${name} must be a positive integer, found ${value}.`)
    }
  }
  const departments = options.departments ?? 1
  if (!Number.isInteger(departments) || departments <= 0 || departments > options.courses) {
    throw new RangeError(
      `departments must be a positive integer of at most ${options.courses}, found ${departments}.`,
    )
  }
  const smallest = Math.floor(options.courses / departments)
  if (options.coursesPerStudent > smallest) {
    throw new RangeError(
      `coursesPerStudent (${options.coursesPerStudent}) cannot exceed the ${smallest} courses ` +
        `of the smallest department.`,
    )
  }
}

/** Splits course indexes 0..courses-1 into `count` consecutive, nearly equal ranges. */
function departmentRanges(courses: number, count: number): { first: number; size: number }[] {
  return Array.from({ length: count }, (_, d) => {
    const first = Math.floor((d * courses) / count)
    return { first, size: Math.floor(((d + 1) * courses) / count) - first }
  })
}

/** "Std_ID_001" style identifiers, zero-padded to at least `minDigits`. */
function numberedIds(prefix: string, count: number, minDigits: number): string[] {
  const digits = Math.max(minDigits, String(count).length)
  return Array.from({ length: count }, (_, i) => `${prefix}${String(i + 1).padStart(digits, '0')}`)
}

/** Small seeded random generator (mulberry32); returns numbers in [0, 1). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const HELP = `Generates the four input files in the format of data/.

Options (all optional):
  --students N              number of students (default ${DEFAULT_DATASET_OPTIONS.students})
  --courses N               number of courses (default ${DEFAULT_DATASET_OPTIONS.courses})
  --classrooms N            number of classrooms (default ${DEFAULT_DATASET_OPTIONS.classrooms})
  --capacity N              seats per classroom (default ${DEFAULT_DATASET_OPTIONS.classroomCapacity})
  --courses-per-student N   courses taken by each student (default ${DEFAULT_DATASET_OPTIONS.coursesPerStudent})
  --departments N           students take courses of one department only (default ${DEFAULT_DATASET_OPTIONS.departments})
  --seed N                  random seed; same options give the same files (default ${DEFAULT_DATASET_OPTIONS.seed})
  --out DIR                 output folder, keep it under tmp/ (default ${DEFAULT_DATASET_OPTIONS.outDir})`

if (import.meta.main) {
  const args = process.argv.slice(2)
  if (args.includes('--help')) {
    console.log(HELP)
  } else {
    try {
      const options = parseDatasetArgs(args)
      generateDataset(options)
      console.log(
        `Wrote ${options.students} students, ${options.courses} courses and ` +
          `${options.classrooms} classrooms (seed ${options.seed}) to ${path.resolve(options.outDir)}`,
      )
    } catch (error) {
      console.error(error instanceof Error ? error.message : error)
      process.exitCode = 1
    }
  }
}
