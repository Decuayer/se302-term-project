/**
 * @file benchmark.ts
 * @module scripts
 *
 * Responsibility: Runs the engine on datasets of increasing size and prints runtime,
 * backtrack count and relaxation steps, for docs/benchmark.md.
 * Usage: npm run benchmark
 *        npm run benchmark -- --students 3000 --courses 150 --classrooms 40 --limit 120
 * With generator options (see generateDataset.ts) it runs that one size instead of the three
 * standard sizes. --limit sets the seconds after which a run is stopped (default 120).
 *
 * Each size is generated with generateDataset into tmp/benchmark/<label>, imported through
 * DataStore exactly like the app imports files, and scheduled from the default 5 days x 4 slots.
 *
 * Owner: Alp Salın (CSP Engine) - D4-6
 */
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

/*
 * Plain `node` only strips TypeScript types: it cannot resolve the extensionless imports in
 * src/ or run constructor parameter properties. These hooks resolve "./x" to "./x.ts" and
 * compile project .ts files with the typescript package before the engine is imported.
 */
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL && /^\.\.?\//.test(specifier) && path.extname(specifier) === '') {
      for (const suffix of ['.ts', '/index.ts']) {
        const url = new URL(specifier + suffix, context.parentURL)
        if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true }
      }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.ts') && !url.includes('/node_modules/')) {
      const fileName = fileURLToPath(url)
      const { outputText } = ts.transpileModule(readFileSync(fileName, 'utf8'), {
        fileName,
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 },
      })
      return { format: 'module', source: outputText, shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})

const { DEFAULT_SCHEDULER_CONFIG } = await import('../src/core/config/defaults')
const { ScheduleConstraintValidator } =
  await import('../src/core/constraints/ScheduleConstraintValidator')
const { ExamSchedulerEngine } = await import('../src/core/engine/ExamSchedulerEngine')
const { DataStore } = await import('../src/core/store/DataStore')
const { NotImplementedError } = await import('../src/shared/errors')
const { datasetFiles, generateDataset, parseDatasetArgs } = await import('./generateDataset')
type DatasetOptions = import('./generateDataset').DatasetOptions

export interface BenchmarkRow {
  label: string
  students: number
  courses: number
  classrooms: number
  elapsedMs: number
  backtrackCount: number
  relaxationSteps: number
  success: boolean
  /** Period of the result, e.g. "7 x 6" (days x slots per day). */
  period: string
  /** Classrooms used by the schedule. */
  roomsUsed: number
  /** Exams held by the busiest classroom (D-10, balanced rooms). */
  maxRoomLoad: number
  /** Fewest and most exams on one day of the period, e.g. "2-3" (D-10, balanced days). */
  examsPerDay: string
  /** Hard-constraint violations found by validateFullSchedule; null without a schedule. */
  violations: number | null
  /** "schedule", "no valid schedule", "stopped at the limit" or an error message. */
  outcome: string
}

export interface BenchmarkSize {
  label: string
  options: Omit<DatasetOptions, 'outDir'>
}

/**
 * The three standard sizes of docs/benchmark.md.
 *  - small: the size and shape of the sample data (every student picks any 3 courses).
 *  - medium, large: students take 4 courses of their own department (10 courses each), so the
 *    conflict graph is realistic. Uniform choice makes nearly every pair of courses conflict;
 *    SR-02 then allows at most 3 of them per day, and more than 30 courses never fit the largest
 *    period of D-03 (10 days x 6 slots).
 */
export const BENCHMARK_SIZES: BenchmarkSize[] = [
  {
    label: 'small',
    options: {
      students: 250,
      courses: 20,
      classrooms: 10,
      classroomCapacity: 40,
      coursesPerStudent: 3,
      seed: 1,
    },
  },
  {
    label: 'medium',
    options: {
      students: 2000,
      courses: 100,
      classrooms: 30,
      classroomCapacity: 120,
      coursesPerStudent: 4,
      departments: 10,
      seed: 1,
    },
  },
  {
    label: 'large',
    options: {
      students: 3200,
      courses: 160,
      classrooms: 40,
      classroomCapacity: 120,
      coursesPerStudent: 4,
      departments: 16,
      seed: 1,
    },
  },
]

/** Seconds after which a run is stopped, like the app's 60 s timeout but adjustable. */
const DEFAULT_LIMIT_SECONDS = 120

export function runBenchmarks(
  sizes: BenchmarkSize[] = BENCHMARK_SIZES,
  limitSeconds = DEFAULT_LIMIT_SECONDS,
): BenchmarkRow[] {
  return sizes.map((size) => runOne(size, limitSeconds))
}

function runOne(size: BenchmarkSize, limitSeconds: number): BenchmarkRow {
  const outDir = path.join('tmp', 'benchmark', size.label)
  generateDataset({ ...size.options, outDir })

  const store = new DataStore()
  for (const [category, file] of Object.entries(datasetFiles(outDir))) {
    store.importFile(category as keyof ReturnType<typeof datasetFiles>, file)
  }
  // the generated files must import exactly like the sample data: accepted, with no issue at all
  const issues = Object.values(store.getStatus()).flatMap((state) => state.issues)
  if (!store.isReady() || issues.length > 0) {
    throw new Error(
      `The generated ${size.label} files were not accepted cleanly by the import: ` +
        JSON.stringify(issues.slice(0, 3)),
    )
  }

  const row: BenchmarkRow = {
    label: size.label,
    students: size.options.students,
    courses: size.options.courses,
    classrooms: size.options.classrooms,
    elapsedMs: 0,
    backtrackCount: 0,
    relaxationSteps: 0,
    success: false,
    period: '',
    roomsUsed: 0,
    maxRoomLoad: 0,
    examsPerDay: '',
    violations: null,
    outcome: '',
  }
  const startedAt = Date.now()
  const deadline = startedAt + limitSeconds * 1000
  try {
    const result = new ExamSchedulerEngine({
      students: store.getStudents(),
      courses: store.getCourses(),
      classrooms: store.getClassrooms(),
      daysCount: DEFAULT_SCHEDULER_CONFIG.daysCount,
      slotsPerDay: DEFAULT_SCHEDULER_CONFIG.slotsPerDay,
      isCancelled: () => Date.now() > deadline,
    }).generateSchedule()
    const last = result.relaxationsApplied.at(-1)
    const days = last?.daysCount ?? DEFAULT_SCHEDULER_CONFIG.daysCount
    const slots = last?.slotsPerDay ?? DEFAULT_SCHEDULER_CONFIG.slotsPerDay
    const perRoom = new Map<string, number>()
    const perDay = Array.from({ length: days }, () => new Set<string>())
    for (const part of result.schedule?.assignments ?? []) {
      perRoom.set(part.classroomId, (perRoom.get(part.classroomId) ?? 0) + 1)
      perDay[part.timeSlot.dayIndex].add(part.courseId)
    }
    const dayCounts = perDay.map((courses) => courses.size)
    Object.assign(row, {
      roomsUsed: result.stats.usedClassroomCount,
      maxRoomLoad: Math.max(0, ...perRoom.values()),
      examsPerDay: result.schedule ? `${Math.min(...dayCounts)}-${Math.max(...dayCounts)}` : '',
      violations: result.schedule
        ? new ScheduleConstraintValidator().validateFullSchedule(
            result.schedule,
            store.getStudents(),
            store.getClassrooms(),
          ).length
        : null,
      elapsedMs: result.stats.elapsedMs,
      backtrackCount: result.stats.backtrackCount,
      relaxationSteps: result.relaxationsApplied.length,
      success: result.success,
      period: `${days} x ${slots}`,
      outcome: result.success
        ? 'schedule'
        : Date.now() > deadline
          ? `stopped at the ${limitSeconds} s limit`
          : 'no valid schedule',
    })
  } catch (error) {
    row.elapsedMs = Date.now() - startedAt
    row.outcome =
      error instanceof NotImplementedError
        ? `no valid schedule (report needs ${error.taskId})`
        : `error: ${error instanceof Error ? error.message : String(error)}`
  }
  return row
}

/** Reads --limit and, when generator options are given, a single custom size. */
function parseBenchmarkArgs(args: string[]): { sizes: BenchmarkSize[]; limitSeconds: number } {
  const rest = [...args]
  let limitSeconds = DEFAULT_LIMIT_SECONDS
  const limitAt = rest.indexOf('--limit')
  if (limitAt >= 0) {
    limitSeconds = Number(rest[limitAt + 1])
    if (!(limitSeconds > 0)) throw new Error('--limit must be a positive number of seconds.')
    rest.splice(limitAt, 2)
  }
  if (rest.length === 0) return { sizes: BENCHMARK_SIZES, limitSeconds }
  // the output folder is always tmp/benchmark/<label>
  return { sizes: [{ label: 'custom', options: parseDatasetArgs(rest) }], limitSeconds }
}

if (import.meta.main) {
  try {
    const { sizes, limitSeconds } = parseBenchmarkArgs(process.argv.slice(2))
    console.log(`Node ${process.version}, ${os.cpus()[0]?.model ?? 'unknown CPU'}`)
    console.table(runBenchmarks(sizes, limitSeconds))
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
