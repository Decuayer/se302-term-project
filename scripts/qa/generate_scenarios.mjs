#!/usr/bin/env node
/**
 * Comprehensive QA Scenario Dataset Generator for Exam Scheduler (SE302 Team 11).
 *
 * Generates 26 isolated test scenario folders under tmp/qa-scenarios/ covering:
 * - Suite A: Smoke & Core Functional / Hard Constraints (SR-01..SR-05)
 * - Suite B: Multi-Room Splitting, Room Fit & Idle/Empty Entities (D-04, D-07, D-10)
 * - Suite C: Period Relaxation & Algorithm Presets (D-02, D-03, Settings)
 * - Suite D: Unsolvable / SR-08 Failure Cases
 * - Suite E: Parser Edge Cases, Flexible Formats, Warnings & Turkish/Unicode
 * - Suite F: Negative / Invalid File, Mismatch, Syntax & Cross-Reference Errors
 * - Suite G: Realistic University Scale, Stress, Cancel, Timeout & High-Backtrack
 *
 * All generation is 100% deterministic (seeded PRNG).
 */

import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '../..')
const ROOT = path.join(REPO_ROOT, 'tmp', 'qa-scenarios')
const EOL = '\r\n'

function mulberry32(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function padIds(prefix, count, minDigits = 3) {
  const digits = Math.max(minDigits, String(count).length)
  return Array.from({ length: count }, (_, i) => `${prefix}${String(i + 1).padStart(digits, '0')}`)
}

function ensureCleanDir(dirName) {
  const dir = path.join(ROOT, dirName)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  return dir
}

function writeStandardScenario(dirName, { students, courses, classrooms, attendance }) {
  const dir = ensureCleanDir(dirName)
  writeFileSync(
    path.join(dir, 'AllStudents.csv'),
    ['ALL OF THE STUDENTS IN THE SYSTEM', ...students, ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'AllCourses.csv'),
    ['ALL OF THE COURSES IN THE SYSTEM', ...courses, ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'AllClassroomsAndTheirCapacities.csv'),
    [
      'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM',
      ...classrooms.map(([id, cap]) => `${id};${cap}`),
      '',
    ].join(EOL),
    'utf8',
  )
  const blocks = []
  for (const [courseId, studentIds] of attendance) {
    blocks.push(courseId)
    blocks.push(`[${studentIds.map((id) => `'${id}'`).join(', ')}]`)
    blocks.push('')
  }
  writeFileSync(path.join(dir, 'AllAttendanceLists.csv'), blocks.join(EOL), 'utf8')
  return dir
}

/**
 * Generates a pairwise-conflicting clique of `n` courses where every pair (i, j)
 * shares 1 unique student (each student takes exactly 2 courses, so SR-01 is never
 * violated by a single student taking >2 exams/day). Optionally adds disjoint filler
 * students to bring each course up to `minPerCourse`.
 */
function buildCliqueDataset(n, { classrooms, minPerCourse = 0 }) {
  const courses = padIds('CourseCode_', n, 2)
  const enrolled = new Map(courses.map((c) => [c, []]))
  const students = []
  let sid = 1
  const nextStudent = () => `Std_ID_${String(sid++).padStart(4, '0')}`

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const s = nextStudent()
      students.push(s)
      enrolled.get(courses[i]).push(s)
      enrolled.get(courses[j]).push(s)
    }
  }
  for (const c of courses) {
    while (enrolled.get(c).length < minPerCourse) {
      const s = nextStudent()
      students.push(s)
      enrolled.get(c).push(s)
    }
  }
  return {
    students,
    courses,
    classrooms,
    attendance: courses.map((c) => [c, enrolled.get(c)]),
  }
}

/** Same algorithm as scripts/generateDataset.ts for D4-6 compatibility. */
function buildSyntheticMultiDept({
  students: studentCount,
  courses: courseCount,
  classrooms: classroomCount,
  classroomCapacity,
  coursesPerStudent,
  departments: deptCount,
  seed = 1,
}) {
  const random = mulberry32(seed)
  const students = padIds('Std_ID_', studentCount, 3)
  const courses = padIds('CourseCode_', courseCount, 2)
  const classrooms = padIds('Classroom_', classroomCount, 2).map((id) => [id, classroomCapacity])

  const departments = Array.from({ length: deptCount }, (_, d) => {
    const first = Math.floor((d * courseCount) / deptCount)
    return { first, size: Math.floor(((d + 1) * courseCount) / deptCount) - first }
  })
  const enrolled = courses.map(() => [])
  students.forEach((studentId, i) => {
    const { first, size } = departments[i % departments.length]
    const turn = Math.floor(i / departments.length)
    const chosen = new Set([first + (turn % size)])
    while (chosen.size < coursesPerStudent) {
      chosen.add(first + Math.floor(random() * size))
    }
    for (const cIdx of [...chosen].sort((a, b) => a - b)) {
      enrolled[cIdx].push(studentId)
    }
  })
  for (const list of enrolled) list.sort()

  return {
    students,
    courses,
    classrooms,
    attendance: courses.map((c, i) => [c, enrolled[i]]),
  }
}

// ============================================================================
// SUITE A: SMOKE & CORE FUNCTIONAL / HARD CONSTRAINTS (SR-01..SR-05)
// ============================================================================

// 01: Minimal Smoke Test (1 student, 1 course, 1 classroom of capacity 1)
writeStandardScenario('01_smoke_minimal', {
  students: ['Std_ID_001'],
  courses: ['CourseCode_01'],
  classrooms: [['Classroom_01', 1]],
  attendance: [['CourseCode_01', ['Std_ID_001']]],
})

// 02: Happy Path Default 5x4 (Zero relaxation, 3 departments, mixed capacities)
{
  const rand = mulberry32(42)
  const students = padIds('Std_ID_', 90, 3)
  const depts = [
    ['CS_101', 'CS_102', 'CS_201', 'CS_202'],
    ['EE_101', 'EE_102', 'EE_201', 'EE_202'],
    ['IE_101', 'IE_102', 'IE_201', 'IE_202'],
  ]
  const courses = depts.flat()
  const enrolled = new Map(courses.map((c) => [c, []]))
  students.forEach((s, idx) => {
    const deptCourses = depts[Math.floor(idx / 30)]
    const chosen = new Set([deptCourses[idx % deptCourses.length]])
    while (chosen.size < 3) {
      chosen.add(deptCourses[Math.floor(rand() * deptCourses.length)])
    }
    for (const c of chosen) enrolled.get(c).push(s)
  })
  writeStandardScenario('02_happy_path_default_5x4', {
    students,
    courses,
    classrooms: [
      ['Room_S1', 20],
      ['Room_S2', 25],
      ['Room_M1', 35],
      ['Room_M2', 35],
      ['Room_L1', 50],
      ['Room_L2', 60],
    ],
    attendance: courses.map((c) => [c, enrolled.get(c)]),
  })
}

// 03: Exact Boundary for SR-01 (max 2/day) & SR-02 (no consecutive slots) in 5x4
{
  const students = padIds('Std_ID_', 25, 3)
  const courses = padIds('CourseCode_', 10, 2)
  // Std_ID_001 takes ALL 10 courses -> exact max possible in 5 days x 4 slots (2/day with gap >= 2)
  const attendance = courses.map((c, idx) => {
    const list = ['Std_ID_001', 'Std_ID_002']
    for (let k = 0; k < 10; k++) {
      list.push(students[2 + ((idx * 3 + k) % 23)])
    }
    return [c, [...new Set(list)].sort()]
  })
  writeStandardScenario('03_exact_boundary_sr01_sr02', {
    students,
    courses,
    classrooms: [
      ['Classroom_01', 20],
      ['Classroom_02', 20],
    ],
    attendance,
  })
}

// 04: Zero Student Conflicts, Room Availability (SR-05) Test
{
  const students = padIds('Std_ID_', 160, 3)
  const courses = padIds('CourseCode_', 16, 2)
  const attendance = courses.map((c, i) => [c, students.slice(i * 10, (i + 1) * 10)])
  writeStandardScenario('04_zero_conflict_parallel_rooms', {
    students,
    courses,
    classrooms: [
      ['Room_A', 15],
      ['Room_B', 15],
    ],
    attendance,
  })
}

// 05: Exact Classroom Capacity Boundary Value Analysis (SR-03 + D-04 Room Fit)
{
  const students = padIds('Std_ID_', 220, 3)
  const spec = [
    ['CAP_10', 10],
    ['CAP_11', 11],
    ['CAP_20', 20],
    ['CAP_21', 21],
    ['CAP_30', 30],
    ['CAP_31', 31],
    ['CAP_50_A', 50],
    ['CAP_50_B', 50],
  ]
  let cursor = 0
  const attendance = spec.map(([code, count]) => {
    const slice = []
    for (let k = 0; k < count; k++) {
      slice.push(students[(cursor + k) % students.length])
    }
    cursor += count
    return [code, [...new Set(slice)].sort()]
  })
  writeStandardScenario('05_boundary_exact_capacity', {
    students,
    courses: spec.map(([code]) => code),
    classrooms: [
      ['Room_10', 10],
      ['Room_20', 20],
      ['Room_30', 30],
      ['Room_50', 50],
    ],
    attendance,
  })
}

// ============================================================================
// SUITE B: MULTI-ROOM SPLITTING, ROOM OPTIMIZATION & IDLE/EMPTY ENTITIES
// ============================================================================

// 06: Multi-Room Split Exact Test (D-04)
{
  const students = padIds('Std_ID_', 180, 3)
  const attendance = [
    ['MEGA_95', students.slice(0, 95)], // needs 50+40+15 (3 rooms)
    ['LARGE_75', students.slice(95, 170)], // needs 50+25 (2 rooms, exact 75!)
    ['MED_40', students.slice(0, 40)], // fits single Room_40
    ['SMALL_25', students.slice(40, 65)], // fits single Room_25
    ['TINY_15', students.slice(65, 80)], // fits single Room_15
    ['MINI_10', students.slice(170, 180)], // fits single Room_15
  ]
  writeStandardScenario('06_multi_room_split_exact', {
    students,
    courses: attendance.map(([c]) => c),
    classrooms: [
      ['Room_50', 50],
      ['Room_40', 40],
      ['Room_30', 30],
      ['Room_25', 25],
      ['Room_15', 15],
    ],
    attendance,
  })
}

// 07: Room Preservation (D-04 Amendment) & Balanced vs MinimizeRooms (D-10)
{
  const students = padIds('Std_ID_', 140, 3)
  const courses = ['BIG_HALL_90', ...padIds('SM_', 9, 2)]
  const attendance = [
    ['BIG_HALL_90', students.slice(0, 90)],
    ['SM_01', students.slice(0, 18)],
    ['SM_02', students.slice(18, 36)],
    ['SM_03', students.slice(36, 54)],
    ['SM_04', students.slice(54, 72)],
    ['SM_05', students.slice(72, 90)],
    ['SM_06', students.slice(90, 108)],
    ['SM_07', students.slice(108, 126)],
    ['SM_08', students.slice(120, 138)],
    ['SM_09', students.slice(122, 140)],
  ]
  writeStandardScenario('07_room_preservation_and_strategy', {
    students,
    courses,
    classrooms: [
      ['Amphitheater_100', 100],
      ['Class_A', 25],
      ['Class_B', 25],
      ['Class_C', 25],
      ['Class_D', 25],
    ],
    attendance,
  })
}

// 08: Idle Classrooms, Examless Students & Zero-Student Courses (D-07, #17, #19)
{
  const students = padIds('Std_ID_', 30, 3) // Std_ID_021..030 have NO courses!
  const courses = [
    'CourseCode_01',
    'CourseCode_02',
    'CourseCode_03',
    'CourseCode_04',
    'CourseCode_05_EmptyList',
    'CourseCode_06_Omitted',
  ]
  const attendance = [
    ['CourseCode_01', students.slice(0, 10)],
    ['CourseCode_02', students.slice(5, 15)],
    ['CourseCode_03', students.slice(10, 20)],
    ['CourseCode_04', students.slice(0, 5)],
    ['CourseCode_05_EmptyList', []],
    // CourseCode_06_Omitted intentionally omitted from attendance
  ]
  writeStandardScenario('08_idle_rooms_examless_students', {
    students,
    courses,
    classrooms: [
      ['Small_15', 15],
      ['Small_20', 20],
      ['Idle_Room_40', 40],
      ['Idle_Room_60', 60],
      ['Idle_Hall_100', 100],
    ],
    attendance,
  })
}

// ============================================================================
// SUITE C: PERIOD RELAXATION & ALGORITHM SETTINGS (D-02, D-03, SETTINGS)
// ============================================================================

// 09: Single-Step Relaxation: 5x4 -> 5x5 (Slots only, "Extra slot 5" / "Ek oturum 5")
writeStandardScenario(
  '09_relaxation_slots_only_5x5',
  buildCliqueDataset(12, {
    classrooms: [
      ['Classroom_01', 25],
      ['Classroom_02', 25],
      ['Classroom_03', 30],
    ],
    minPerCourse: 15,
  }),
)

// 10: Multi-Step Relaxation: 5x4 -> 5x5 -> 5x6 -> 6x6 -> 7x6 (Clique of 20 courses)
writeStandardScenario(
  '10_relaxation_slots_and_days_7x6',
  buildCliqueDataset(20, {
    classrooms: [
      ['Classroom_01', 35],
      ['Classroom_02', 35],
      ['Classroom_03', 35],
      ['Classroom_04', 35],
    ],
    minPerCourse: 25,
  }),
)

// 11: Exact Upper Boundary of Default D-03 Relaxation: 10 days x 6 slots (Clique of 30)
writeStandardScenario(
  '11_relaxation_max_limit_10x6',
  buildCliqueDataset(30, {
    classrooms: [
      ['Classroom_01', 35],
      ['Classroom_02', 35],
      ['Classroom_03', 35],
      ['Classroom_04', 35],
    ],
  }),
)

// 12: Algorithm Presets & Priority Order Comparison Sandbox
{
  const students = padIds('Std_ID_', 120, 3)
  const spec = [
    ['TRK1_A', 0, 12],
    ['TRK1_B', 4, 22],
    ['TRK1_C', 10, 34],
    ['TRK1_D', 15, 47],
    ['TRK1_E', 0, 45],
    ['TRK2_A', 45, 57],
    ['TRK2_B', 48, 66],
    ['TRK2_C', 52, 76],
    ['TRK2_D', 55, 87],
    ['TRK2_E', 45, 85],
    ['TRK3_A', 85, 97],
    ['TRK3_B', 88, 106],
    ['TRK3_C', 92, 116],
    ['TRK3_D', 95, 120],
    ['TRK3_E', 85, 118],
  ]
  writeStandardScenario('12_algorithm_presets_comparison', {
    students,
    courses: spec.map(([c]) => c),
    classrooms: [
      ['Lab_20', 20],
      ['Room_25A', 25],
      ['Room_25B', 25],
      ['Room_35A', 35],
      ['Room_35B', 35],
      ['Hall_50', 50],
    ],
    attendance: spec.map(([c, a, b]) => [c, students.slice(a, b)]),
  })
}

// ============================================================================
// SUITE D: UNSOLVABLE / SR-08 HARD FAILURE SCENARIOS
// ============================================================================

// 13: Total Combined Classroom Capacity Exceeded (120 students vs 80 total seats)
{
  const students = padIds('Std_ID_', 120, 3)
  writeStandardScenario('13_unsolvable_capacity_exceeds_total', {
    students,
    courses: ['MEGA_120', 'NORMAL_20'],
    classrooms: [
      ['Room_A', 30],
      ['Room_B', 30],
      ['Room_C', 20],
    ],
    attendance: [
      ['MEGA_120', students.slice(0, 120)],
      ['NORMAL_20', students.slice(0, 20)],
    ],
  })
}

// 14: Conflict Clique = 31 (Exceeds Default D-03 Limit 10x6 = 30 by +1)
writeStandardScenario(
  '14_unsolvable_clique_over_max_31',
  buildCliqueDataset(31, {
    classrooms: [
      ['Classroom_01', 40],
      ['Classroom_02', 40],
      ['Classroom_03', 40],
      ['Classroom_04', 40],
    ],
  }),
)

// 15: Room-Slot Bottleneck (65 disjoint courses > 60 total slots in 10x6 with 1 room)
{
  const students = padIds('Std_ID_', 65, 3)
  const courses = padIds('CourseCode_', 65, 2)
  writeStandardScenario('15_unsolvable_room_bottleneck', {
    students,
    courses,
    classrooms: [['Single_Room', 10]],
    attendance: courses.map((c, i) => [c, [students[i]]]),
  })
}

// 16: Single 1-Seat Classroom (Release Test Plan Step 6.10)
{
  const students = padIds('Std_ID_', 10, 3)
  writeStandardScenario('16_unsolvable_single_seat_room', {
    students,
    courses: ['CourseCode_01', 'CourseCode_02'],
    classrooms: [['Tiny_Room_01', 1]],
    attendance: [
      ['CourseCode_01', students.slice(0, 5)],
      ['CourseCode_02', students.slice(5, 10)],
    ],
  })
}

// ============================================================================
// SUITE E: PARSER EDGE CASES, FLEXIBLE FORMATS, WARNINGS & TURKISH/UNICODE
// ============================================================================

// 17: Valid Files with Every Non-Fatal Parser Quirk & Warning
{
  const dir = ensureCleanDir('17_parser_valid_warnings_and_quirks')

  // .txt extension + UTF-8 BOM + single-word heading (triggers heading warning) + duplicate + blank lines + mixed EOL
  const studentsContent =
    '\uFEFFSTUDENTS\r\n' +
    '\r\n' +
    'Std_ID_001\n' +
    'Std_ID_002\r\n' +
    'Std_ID_003\n' +
    'Std_ID_003\n' + // duplicate warning
    '   Std_ID_004   \r\n' +
    'Std_ID_005\n' +
    'Std_ID_006\n' +
    'Std_ID_007\n' +
    'Std_ID_008\n'
  writeFileSync(path.join(dir, 'AllStudents.txt'), studentsContent, 'utf8')

  // .txt extension + NO heading + LF endings + duplicate course
  const coursesContent =
    'CourseCode_01\n' +
    'CourseCode_02\n' +
    'CourseCode_02\n' + // duplicate warning
    'CourseCode_03\n' +
    'CourseCode_04\n' +
    'CourseCode_05\n'
  writeFileSync(path.join(dir, 'AllCourses.txt'), coursesContent, 'utf8')

  // Old Mac CR-only (\r) line endings + trailing spaces + duplicate classroom
  const classroomsContent = [
    'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM',
    'Classroom_01;10   ',
    'Classroom_02 ; 15 ',
    'Classroom_02;20', // duplicate warning (first capacity 15 is kept)
    'Classroom_03;20',
  ].join('\r')
  writeFileSync(path.join(dir, 'AllClassroomsAndTheirCapacities.csv'), classroomsContent, 'utf8')

  // Attendance with optional heading + quotes variants + ; and space separators + multi-line + warnings
  const attendanceContent = [
    'ALL ATTENDANCE LISTS IN THE SYSTEM',
    '',
    "['Std_ID_001']", // warning: orphan student list without course code
    '',
    'CourseCode_01',
    '["Std_ID_001", \'Std_ID_002\', Std_ID_003; Std_ID_004 Std_ID_001]', // mixed quotes, ; & space, duplicate Std_ID_001
    '',
    'CourseCode_02',
    "['Std_ID_002', 'Std_ID_005',", // multi-line list
    " 'Std_ID_006',",
    " 'Std_ID_007']",
    '',
    'CourseCode_02', // warning: duplicate course block
    "['Std_ID_008']",
    '',
    'CourseCode_03', // warning: course without student list (next line is CourseCode_04)
    'CourseCode_04',
    "['Std_ID_005', 'Std_ID_008'", // warning: unclosed ']'
    '',
    'CourseCode_05',
    "['Std_ID_001', 'Std_ID_008']",
    '',
  ].join(EOL)
  writeFileSync(path.join(dir, 'AllAttendanceLists.csv'), attendanceContent, 'utf8')
}

// 18: Turkish Unicode Characters & Realistic Special Identifiers (Export BOM / PDF / Search)
{
  const students = [
    'ÖĞR-2026-001',
    'Çalışkan_002',
    'Şimşek_003',
    'İzmirli_004',
    'Güneş_005',
    'Ünlü_006',
    'Ağaç_007',
    'Büyük_008',
    'Çiçek_009',
    'Doğan_010',
    'Erdoğan_011',
    'Fırat_012',
    'Gökçe_013',
    'Işık_014',
    'Kılıç_015',
    'Öztürk_016',
    'Şahin_017',
    'Taşçı_018',
    'Uğur_019',
    'Yıldız_020',
    'Zeybek_021',
    'Aksoy_022',
    'Başar_023',
    'Çağlar_024',
    'Demirci_025',
    'Eğitim_026',
    'Güçlü_027',
    'İpek_028',
    'Karşıyaka_029',
    'Müge_030',
  ]
  const courses = [
    'SE-302',
    'CENG-101.01',
    'MÜH_204',
    'TÜRK-101',
    'İŞL_305',
    'HUK-210',
    'MİM_108',
    'MAT-201.02',
  ]
  const classrooms = [
    ['Müh-B104', 15],
    ['Amfi_Öğr_1', 30],
    ['Lab_Çalışma', 12],
    ['Sınıf_Ş2', 20],
  ]
  const attendance = [
    ['SE-302', students.slice(0, 12)],
    ['CENG-101.01', students.slice(6, 18)],
    ['MÜH_204', students.slice(12, 24)],
    ['TÜRK-101', students.slice(0, 22)],
    ['İŞL_305', students.slice(18, 30)],
    ['HUK-210', students.slice(15, 25)],
    ['MİM_108', students.slice(0, 10)],
    ['MAT-201.02', students.slice(10, 26)],
  ]
  writeStandardScenario('18_turkish_unicode_and_special_ids', {
    students,
    courses,
    classrooms,
    attendance,
  })
}

// ============================================================================
// SUITE F: NEGATIVE / INVALID INPUT & VALIDATION ERROR TEST KITS
// ============================================================================

// 19: Invalid File Basics (Extension, Empty, Whitespace, Heading-Only, Non-UTF-8)
{
  const dir = ensureCleanDir('19_invalid_file_basics')
  writeFileSync(
    path.join(dir, '01_wrong_extension.xlsx'),
    'ALL OF THE STUDENTS\r\nStd_ID_001\r\n',
    'utf8',
  )
  writeFileSync(
    path.join(dir, '02_wrong_extension.json'),
    '{"students": ["Std_ID_001"]}\n',
    'utf8',
  )
  writeFileSync(path.join(dir, '03_no_extension'), 'ALL OF THE STUDENTS\r\nStd_ID_001\r\n', 'utf8')
  writeFileSync(path.join(dir, '04_empty_0_bytes.csv'), '', 'utf8')
  writeFileSync(path.join(dir, '05_only_whitespace.csv'), '   \r\n\t\r\n   \n', 'utf8')
  writeFileSync(
    path.join(dir, '06_only_heading_students.csv'),
    'ALL OF THE STUDENTS IN THE SYSTEM\r\n',
    'utf8',
  )
  writeFileSync(
    path.join(dir, '07_only_heading_classrooms.csv'),
    'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM\r\n',
    'utf8',
  )
  // Invalid UTF-8 byte sequence (Windows-1254 / Latin-1 bytes 0xD6, 0xC7, 0xDE, 0xFF)
  writeFileSync(
    path.join(dir, '08_non_utf8_invalid_bytes.csv'),
    Buffer.from([
      ...Buffer.from('ALL OF THE STUDENTS\r\n'),
      0xd6,
      0xc7,
      0xde,
      0xff,
      0xfe,
      ...Buffer.from('_001\r\n'),
    ]),
  )
}

// 20: Category Mismatch Test Kit (Valid files meant to be dropped on WRONG cards)
writeStandardScenario('20_invalid_category_mismatch', {
  students: ['Std_ID_001', 'Std_ID_002', 'Std_ID_003'],
  courses: ['CourseCode_01', 'CourseCode_02'],
  classrooms: [
    ['Classroom_01', 30],
    ['Classroom_02', 40],
  ],
  attendance: [
    ['CourseCode_01', ['Std_ID_001', 'Std_ID_002']],
    ['CourseCode_02', ['Std_ID_002', 'Std_ID_003']],
  ],
})

// 21: Line-Numbered Syntax Errors (ParseError)
{
  const dir = ensureCleanDir('21_invalid_syntax_errors')
  writeFileSync(
    path.join(dir, 'students_space_in_id.csv'),
    ['ALL OF THE STUDENTS', 'Std_ID_001', 'Std_ID_002', 'Std ID 003', 'Std_ID_004', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'students_semicolon_in_id.csv'),
    ['ALL OF THE STUDENTS', 'Std_ID_001', 'Std_ID_002;extra', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'courses_comma_in_id.csv'),
    ['ALL OF THE COURSES', 'CourseCode_01', 'CourseCode_02,CourseCode_03', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'classrooms_text_capacity.csv'),
    ['ALL OF THE CLASSROOMS', 'Classroom_01;40', 'Classroom_02;forty', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'classrooms_zero_capacity.csv'),
    ['ALL OF THE CLASSROOMS', 'Classroom_01;40', 'Classroom_02;0', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'classrooms_negative_capacity.csv'),
    ['ALL OF THE CLASSROOMS', 'Classroom_01;40', 'Classroom_02;-15', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'classrooms_decimal_capacity.csv'),
    ['ALL OF THE CLASSROOMS', 'Classroom_01;40', 'Classroom_02;40.5', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'classrooms_comma_separator.csv'),
    ['ALL OF THE CLASSROOMS', 'Classroom_01;40', 'Classroom_02,40', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'classrooms_three_columns.csv'),
    ['ALL OF THE CLASSROOMS', 'Classroom_01;40', 'Classroom_02;40;BuildingA', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'classrooms_empty_id.csv'),
    ['ALL OF THE CLASSROOMS', 'Classroom_01;40', ';40', ''].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'attendance_no_valid_blocks.csv'),
    ['CourseCode_01', 'Not A Valid List', "['Orphan_Student']", ''].join(EOL),
    'utf8',
  )
}

// 22: Cross-File Reference Violations + Post-Import Replace Scenario (Step 5.6 & 5.7)
{
  const dir = writeStandardScenario('22_invalid_cross_references', {
    students: padIds('Std_ID_', 10, 3),
    courses: ['CourseCode_01', 'CourseCode_02', 'CourseCode_03'],
    classrooms: [
      ['Classroom_01', 30],
      ['Classroom_02', 30],
    ],
    attendance: [
      [
        'CourseCode_01',
        [
          'Std_ID_001',
          'Std_ID_002',
          'GHOST_STD_01',
          'GHOST_STD_02',
          'GHOST_STD_03',
          'GHOST_STD_04',
          'GHOST_STD_05',
          'GHOST_STD_06',
          'GHOST_STD_07',
        ],
      ],
      ['CourseCode_02', ['Std_ID_003', 'Std_ID_004']],
      ['GHOST_COURSE_01', ['Std_ID_005']],
      ['GHOST_COURSE_02', ['Std_ID_006']],
    ],
  })
  // Clean attendance file for testing "replace Students with partial list" (Step 5.7)
  writeFileSync(
    path.join(dir, 'AllAttendanceLists_clean.csv'),
    [
      'CourseCode_01',
      "['Std_ID_001', 'Std_ID_002', 'Std_ID_003', 'Std_ID_004', 'Std_ID_005']",
      '',
      'CourseCode_02',
      "['Std_ID_006', 'Std_ID_007', 'Std_ID_008', 'Std_ID_009', 'Std_ID_010']",
      '',
      'CourseCode_03',
      "['Std_ID_001', 'Std_ID_006']",
      '',
    ].join(EOL),
    'utf8',
  )
  writeFileSync(
    path.join(dir, 'AllStudents_partial_only_2.csv'),
    ['ALL OF THE STUDENTS', 'Std_ID_001', 'Std_ID_002', ''].join(EOL),
    'utf8',
  )
}

// ============================================================================
// SUITE G: REALISTIC UNIVERSITY SCALE, STRESS, CANCEL, TIMEOUT & BACKTRACK
// ============================================================================

// 23: Realistic Multi-Faculty University (600 students, 42 courses, 18 classrooms, pool courses + splits)
{
  const rand = mulberry32(2026)
  const students = padIds('Std_2026_', 600, 4)
  const faculties = [
    { prefix: 'SE', courses: ['SE_101', 'SE_102', 'SE_201', 'SE_202', 'SE_301', 'SE_302', 'SE_401', 'SE_402'] },
    { prefix: 'CE', courses: ['CE_101', 'CE_102', 'CE_201', 'CE_202', 'CE_301', 'CE_302', 'CE_401', 'CE_402'] },
    { prefix: 'BUS', courses: ['BUS_101', 'BUS_102', 'BUS_201', 'BUS_202', 'BUS_301', 'BUS_302', 'BUS_401', 'BUS_402'] },
    { prefix: 'LAW', courses: ['LAW_101', 'LAW_102', 'LAW_201', 'LAW_202', 'LAW_301', 'LAW_302', 'LAW_401', 'LAW_402'] },
  ]
  const poolCourses = ['ENG_101', 'TUR_101', 'MATH_101', 'HIST_101']
  const electives = ['ELEC_AI', 'ELEC_ETHICS', 'ELEC_FIN', 'ELEC_UX', 'ELEC_CYBER', 'ELEC_创业_INT'.replace('创业', 'ENTR')]
  const courses = [...faculties.flatMap((f) => f.courses), ...poolCourses, ...electives]
  const enrolled = new Map(courses.map((c) => [c, []]))

  // 585 active students (15 Erasmus/thesis students remain examless!)
  for (let i = 0; i < 585; i++) {
    const s = students[i]
    const fac = faculties[i % faculties.length]
    const year = Math.floor(i / faculties.length) % 4 // 0..3 -> 1st..4th year
    // 2 compulsory courses from student's own year/faculty
    enrolled.get(fac.courses[year * 2]).push(s)
    enrolled.get(fac.courses[year * 2 + 1]).push(s)
    // 1st-year students take common pool courses (creates realistic >90 multi-room splits!)
    if (year === 0) {
      enrolled.get('ENG_101').push(s)
      enrolled.get('TUR_101').push(s)
      if (fac.prefix === 'SE' || fac.prefix === 'CE') enrolled.get('MATH_101').push(s)
      else enrolled.get('HIST_101').push(s)
    } else if (year === 1) {
      // 2nd year takes 1 pool course + 1 elective
      enrolled.get(fac.prefix === 'SE' || fac.prefix === 'CE' ? 'MATH_101' : 'HIST_101').push(s)
      enrolled.get(electives[Math.floor(rand() * electives.length)]).push(s)
    } else {
      // 3rd/4th year takes 1-2 electives
      const e1 = Math.floor(rand() * electives.length)
      enrolled.get(electives[e1]).push(s)
      if (rand() < 0.4) {
        const e2 = (e1 + 1 + Math.floor(rand() * (electives.length - 1))) % electives.length
        enrolled.get(electives[e2]).push(s)
      }
    }
  }

  writeStandardScenario('23_realistic_izmir_uni_medium', {
    students,
    courses,
    classrooms: [
      ['Amfi_M1', 90],
      ['Amfi_M2', 80],
      ['M201', 50],
      ['M202', 50],
      ['M203', 50],
      ['M204', 50],
      ['C101', 35],
      ['C102', 35],
      ['C103', 35],
      ['C104', 35],
      ['C105', 35],
      ['C106', 35],
      ['C201', 25],
      ['C202', 25],
      ['C203', 25],
      ['C204', 25],
      ['Lab_01', 20],
      ['Lab_02', 20],
      ['Reserve_Hall_1', 120],
      ['Reserve_Hall_2', 120],
    ],
    attendance: courses.map((c) => [c, [...new Set(enrolled.get(c))].sort()]),
  })
}

// 24: Large Stress / UI Responsiveness & Cancel Test (Release Test Plan Sec. 7.1-7.6)
writeStandardScenario(
  '24_stress_large_responsive_10s',
  buildSyntheticMultiDept({
    students: 2400,
    courses: 120,
    departments: 12,
    classrooms: 30,
    classroomCapacity: 120,
    coursesPerStudent: 4,
    seed: 1,
  }),
)

// 25: Timeout Stress Test (Release Test Plan Sec. 7.7 / D-05 60s timeout)
writeStandardScenario(
  '25_stress_timeout_60s',
  buildSyntheticMultiDept({
    students: 6000,
    courses: 300,
    departments: 30,
    classrooms: 40,
    classroomCapacity: 120,
    coursesPerStudent: 4,
    seed: 1,
  }),
)

// 26: Adversarial Dense Conflict & Tight Room Competition (Forces MRV + Backtracking)
{
  const rand = mulberry32(999)
  const students = padIds('Std_ID_', 180, 3)
  const courses = padIds('CourseCode_', 20, 2)
  const enrolled = new Map(courses.map((c) => [c, []]))
  // Construct 4 tightly linked clusters of 5 courses with cross-cluster bridge students
  // plus tight room capacities so greedy choices hit dead ends and backtrack.
  for (let i = 0; i < 180; i++) {
    const s = students[i]
    const cluster = i % 4
    const base = cluster * 5
    const chosen = new Set([base + (i % 5)])
    while (chosen.size < 4) {
      if (rand() < 0.78) {
        chosen.add(base + Math.floor(rand() * 5))
      } else {
        chosen.add(Math.floor(rand() * 20))
      }
    }
    for (const cIdx of chosen) enrolled.get(courses[cIdx]).push(s)
  }
  writeStandardScenario('26_high_backtrack_adversarial', {
    students,
    courses,
    classrooms: [
      ['Big_A', 50],
      ['Big_B', 45],
      ['Med_A', 35],
      ['Small_A', 25],
    ],
    attendance: courses.map((c) => [c, [...new Set(enrolled.get(c))].sort()]),
  })
}

console.log('Successfully generated all 26 QA scenario folders in:', ROOT)
