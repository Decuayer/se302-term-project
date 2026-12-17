#!/usr/bin/env node
/**
 * Runs every generated QA scenario through the real DataStore, CsvParserService,
 * ExamSchedulerEngine, and ScheduleConstraintValidator to verify exact expected
 * outcomes before documenting them in the QA Test Guide.
 */
import { existsSync, readdirSync } from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(specifier, ctx, next) {
    if (
      specifier.startsWith('.') &&
      !specifier.endsWith('.ts') &&
      !specifier.endsWith('.js') &&
      ctx.parentURL
    ) {
      const cand = new URL(`${specifier}.ts`, ctx.parentURL)
      if (existsSync(fileURLToPath(cand))) return next(cand.href, ctx)
    }
    return next(specifier, ctx)
  },
})

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '../..')
const SCENARIOS_ROOT = path.join(REPO_ROOT, 'tmp', 'qa-scenarios')

const { DataStore } = await import(path.join(REPO_ROOT, 'src/core/store/DataStore.ts'))
const { ExamSchedulerEngine } = await import(
  path.join(REPO_ROOT, 'src/core/engine/ExamSchedulerEngine.ts')
)
const { ScheduleConstraintValidator } = await import(
  path.join(REPO_ROOT, 'src/core/constraints/ScheduleConstraintValidator.ts')
)
const { DEFAULT_SCHEDULER_CONFIG } = await import(
  path.join(REPO_ROOT, 'src/core/config/defaults.ts')
)
const { ALGORITHM_PRESETS, DEFAULT_APP_SETTINGS, cloneAppSettings, toSchedulerConfig } =
  await import(path.join(REPO_ROOT, 'src/core/config/settings.ts'))
const { NotImplementedError } = await import(path.join(REPO_ROOT, 'src/shared/errors.ts'))

function findScenarioFiles(dir) {
  const entries = readdirSync(dir)
  const find = (prefix) => entries.find((e) => e.startsWith(prefix))
  return {
    students: find('AllStudents.'),
    courses: find('AllCourses.'),
    classrooms: find('AllClassroomsAndTheirCapacities.'),
    attendance: find('AllAttendanceLists.'),
  }
}

function runStandardScenario(name, { config = DEFAULT_SCHEDULER_CONFIG, maxMs = 15000 } = {}) {
  const dir = path.join(SCENARIOS_ROOT, name)
  const files = findScenarioFiles(dir)
  const store = new DataStore()
  store.importFile('students', path.join(dir, files.students))
  store.importFile('courses', path.join(dir, files.courses))
  store.importFile('classrooms', path.join(dir, files.classrooms))
  store.importFile('attendance', path.join(dir, files.attendance))

  const status = store.getStatus()
  const ready = store.isReady()
  const warnings = Object.entries(status).flatMap(([cat, st]) =>
    st.issues.filter((i) => i.severity === 'warning').map((i) => `${cat}: ${i.message}`),
  )
  const errors = Object.entries(status).flatMap(([cat, st]) =>
    st.issues.filter((i) => i.severity === 'error').map((i) => `${cat}: ${i.message}`),
  )

  const summary = {
    name,
    ready,
    counts: {
      students: status.students.recordCount,
      courses: status.courses.recordCount,
      classrooms: status.classrooms.recordCount,
      attendance: status.attendance.recordCount,
    },
    warnings,
    errors,
    engine: null,
  }

  if (!ready) return summary

  const startedAt = Date.now()
  const engine = new ExamSchedulerEngine({
    students: store.getStudents(),
    courses: store.getCourses(),
    classrooms: store.getClassrooms(),
    daysCount: config.daysCount,
    slotsPerDay: config.slotsPerDay,
    config,
    isCancelled: () => Date.now() - startedAt > maxMs,
  })

  try {
    const res = engine.generateSchedule()
    if (res.success && res.schedule) {
      const validator = new ScheduleConstraintValidator(config)
      const violations = validator.validateFullSchedule(
        res.schedule,
        store.getStudents(),
        store.getClassrooms(),
      )
      const courseParts = new Map()
      for (const a of res.schedule.assignments) {
        courseParts.set(a.courseId, (courseParts.get(a.courseId) ?? 0) + 1)
      }
      const splitCourses = [...courseParts.entries()]
        .filter(([, count]) => count > 1)
        .map(([cid, count]) => `${cid}(${count} rooms)`)
      summary.engine = {
        outcome: 'SOLVED',
        period: `${res.schedule.daysCount}x${res.schedule.slotsPerDay}`,
        relaxations: res.relaxationsApplied.map(
          (r) => `${r.kind}->${r.daysCount}x${r.slotsPerDay}`,
        ),
        assignments: res.schedule.assignments.length,
        splitCourses,
        stats: res.stats,
        violations: violations.length,
      }
    } else {
      summary.engine = {
        outcome: Date.now() - startedAt > maxMs ? 'CANCELLED_OR_TIMEOUT' : 'FAILED',
        elapsedMs: res.stats.elapsedMs,
        backtracks: res.stats.backtrackCount,
        relaxations: res.relaxationsApplied.map(
          (r) => `${r.kind}->${r.daysCount}x${r.slotsPerDay}`,
        ),
      }
    }
  } catch (err) {
    if (err instanceof NotImplementedError) {
      summary.engine = {
        outcome: `UNSOLVABLE_D3_6_STUB (${err.message})`,
        elapsedMs: Date.now() - startedAt,
      }
    } else {
      summary.engine = { outcome: `UNEXPECTED_ERROR: ${err.message}` }
    }
  }
  return summary
}

const STANDARD_SOLVABLE_AND_UNSOLVABLE = [
  '01_smoke_minimal',
  '02_happy_path_default_5x4',
  '03_exact_boundary_sr01_sr02',
  '04_zero_conflict_parallel_rooms',
  '05_boundary_exact_capacity',
  '06_multi_room_split_exact',
  '07_room_preservation_and_strategy',
  '08_idle_rooms_examless_students',
  '09_relaxation_slots_only_5x5',
  '10_relaxation_slots_and_days_7x6',
  '11_relaxation_max_limit_10x6',
  '12_algorithm_presets_comparison',
  '13_unsolvable_capacity_exceeds_total',
  '14_unsolvable_clique_over_max_31',
  '15_unsolvable_room_bottleneck',
  '16_unsolvable_single_seat_room',
  '17_parser_valid_warnings_and_quirks',
  '18_turkish_unicode_and_special_ids',
  '22_invalid_cross_references',
  '23_realistic_izmir_uni_medium',
  '24_stress_large_responsive_10s',
  '26_high_backtrack_adversarial',
]

console.log('=== STANDARD SCENARIO VERIFICATION ===')
for (const name of STANDARD_SOLVABLE_AND_UNSOLVABLE) {
  const maxMs = name === '24_stress_large_responsive_10s' ? 25000 : 10000
  const result = runStandardScenario(name, { maxMs })
  console.log(`\n[${name}]`)
  console.log(JSON.stringify(result, null, 2))
}

console.log('\n=== 25_stress_timeout_60s (1500ms probe to confirm >1.5s & cancel works) ===')
console.log(
  JSON.stringify(runStandardScenario('25_stress_timeout_60s', { maxMs: 1500 }), null, 2),
)

console.log('\n=== EXTRA SETTINGS / VARIATION CHECKS ===')
// Check Scenario 06 with allowMultiRoomCourses = false
{
  const cfg = { ...DEFAULT_SCHEDULER_CONFIG, allowMultiRoomCourses: false }
  console.log(
    '[06_multi_room_split_exact | allowMultiRoomCourses=false]',
    JSON.stringify(runStandardScenario('06_multi_room_split_exact', { config: cfg }).engine),
  )
}
// Check Scenario 07 with balanced vs minimizeRooms
for (const presetId of ['balanced', 'minimizeRooms']) {
  const s = cloneAppSettings(DEFAULT_APP_SETTINGS)
  Object.assign(s.algorithm, ALGORITHM_PRESETS[presetId])
  const res = runStandardScenario('07_room_preservation_and_strategy', {
    config: toSchedulerConfig(s),
  })
  console.log(`[07 | preset=${presetId}]`, JSON.stringify(res.engine))
}
// Check Scenario 10 with dayThenSlot vs relaxation disabled
{
  const s1 = cloneAppSettings(DEFAULT_APP_SETTINGS)
  s1.relaxation.order = ['addDay', 'addSlotPerDay']
  console.log(
    '[10 | order=addDay->addSlotPerDay]',
    JSON.stringify(
      runStandardScenario('10_relaxation_slots_and_days_7x6', {
        config: toSchedulerConfig(s1),
      }).engine,
    ),
  )
  const s2 = cloneAppSettings(DEFAULT_APP_SETTINGS)
  s2.relaxation.enabled = false
  console.log(
    '[10 | relaxation=disabled]',
    JSON.stringify(
      runStandardScenario('10_relaxation_slots_and_days_7x6', {
        config: toSchedulerConfig(s2),
      }).engine,
    ),
  )
}
// Check Scenario 12 across all 4 presets
for (const presetId of ['balanced', 'minimizeRooms', 'dayBalanceFirst', 'chronologicalFirst']) {
  const s = cloneAppSettings(DEFAULT_APP_SETTINGS)
  Object.assign(s.algorithm, ALGORITHM_PRESETS[presetId])
  const res = runStandardScenario('12_algorithm_presets_comparison', {
    config: toSchedulerConfig(s),
  })
  console.log(`[12 | preset=${presetId}]`, JSON.stringify(res.engine))
}
// Check Scenario 14 with maxDaysCount = 11
{
  const s = cloneAppSettings(DEFAULT_APP_SETTINGS)
  s.relaxation.maxDaysCount = 11
  console.log(
    '[14 | maxDaysCount=11]',
    JSON.stringify(
      runStandardScenario('14_unsolvable_clique_over_max_31', {
        config: toSchedulerConfig(s),
      }).engine,
    ),
  )
}

console.log('\n=== NEGATIVE FILE KITS VERIFICATION (19, 20, 21) ===')
{
  const dir19 = path.join(SCENARIOS_ROOT, '19_invalid_file_basics')
  const cases19 = [
    ['students', '01_wrong_extension.xlsx'],
    ['students', '02_wrong_extension.json'],
    ['students', '03_no_extension'],
    ['students', '04_empty_0_bytes.csv'],
    ['students', '05_only_whitespace.csv'],
    ['students', '06_only_heading_students.csv'],
    ['classrooms', '07_only_heading_classrooms.csv'],
    ['students', '08_non_utf8_invalid_bytes.csv'],
  ]
  for (const [cat, file] of cases19) {
    const st = new DataStore().importFile(cat, path.join(dir19, file))
    console.log(`[19/${file} -> ${cat}] status=${st.status} | ${st.issues.map((i) => i.message).join(' ; ')}`)
  }
}
{
  const dir20 = path.join(SCENARIOS_ROOT, '20_invalid_category_mismatch')
  const cases20 = [
    ['students', 'AllCourses.csv'],
    ['courses', 'AllClassroomsAndTheirCapacities.csv'],
    ['classrooms', 'AllAttendanceLists.csv'],
    ['attendance', 'AllStudents.csv'],
  ]
  for (const [cat, file] of cases20) {
    const st = new DataStore().importFile(cat, path.join(dir20, file))
    console.log(`[20/${file} -> ${cat}] status=${st.status} | ${st.issues.map((i) => i.message).join(' ; ')}`)
  }
}
{
  const dir21 = path.join(SCENARIOS_ROOT, '21_invalid_syntax_errors')
  const cases21 = [
    ['students', 'students_space_in_id.csv'],
    ['students', 'students_semicolon_in_id.csv'],
    ['courses', 'courses_comma_in_id.csv'],
    ['classrooms', 'classrooms_text_capacity.csv'],
    ['classrooms', 'classrooms_zero_capacity.csv'],
    ['classrooms', 'classrooms_negative_capacity.csv'],
    ['classrooms', 'classrooms_decimal_capacity.csv'],
    ['classrooms', 'classrooms_comma_separator.csv'],
    ['classrooms', 'classrooms_three_columns.csv'],
    ['classrooms', 'classrooms_empty_id.csv'],
    ['attendance', 'attendance_no_valid_blocks.csv'],
  ]
  for (const [cat, file] of cases21) {
    const st = new DataStore().importFile(cat, path.join(dir21, file))
    console.log(
      `[21/${file} -> ${cat}] status=${st.status} | ${st.issues.map((i) => `line=${i.lineNumber}: ${i.message}`).join(' ; ')}`,
    )
  }
}
