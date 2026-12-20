import { scheduleDate } from '../../src/core/config/examPeriod'
/**
 * End-to-end tests driving the packaged Electron app with Playwright.
 * Owner: Utku Durmaz - D6-6
 * Covers the six acceptance checks of SRS Section 7; the test names start with "SRS 7.n".
 * Requires a production build first: npm run build:nopack. In CI they run on Linux under xvfb.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test'
import { datasetFiles, generateDataset } from '../../scripts/generateDataset'
import type { ScheduleDto, SchedulerRunResponse } from '../../src/shared/ipcTypes'
import { SAMPLE_COUNTS, SAMPLE_FILES } from '../helpers/sampleData'
import {
  classroomProblems,
  studentsInSameOrAdjacentSlots,
  studentsOverDailyLimit,
} from './scheduleChecks'

// Launch from the project root so app.getAppPath() matches the packaged layout
// (launching app/main.js directly makes electron-serve look in app/app).
const PROJECT_ROOT = path.resolve(import.meta.dirname, '../..')
// GitHub's Ubuntu runners don't allow Chromium's sandbox for an unpackaged Electron binary.
const SANDBOX_ARGS = process.platform === 'linux' ? ['--no-sandbox'] : []

test.describe('Exam Scheduler', () => {
  test('opens Exam Scheduler and retains access to the dashboard during setup', async () => {
    const app = await electron.launch({
      args: [
        ...SANDBOX_ARGS,
        PROJECT_ROOT,
        `--user-data-dir=${test.info().outputPath('electron-profile')}`,
      ],
      env: { ...process.env, NODE_ENV: 'production' },
    })
    try {
      const window = await app.firstWindow()
      const pageErrors: string[] = []
      window.on('pageerror', (error) => pageErrors.push(error.message))
      const sidebar = window.locator('.exam-sidebar')
      await expect(window.getByRole('heading', { name: 'Exam Scheduler' })).toBeVisible()
      await expect(window.getByTestId('onboarding-welcome-modal')).toBeVisible()
      await window.getByTestId('onboarding-skip').click()
      await expect(window.getByTestId('onboarding-welcome-modal')).toBeHidden()
      await expect(sidebar).toHaveCSS('width', '260px')
      await sidebar.locator('label').filter({ hasText: /^EN$/ }).click()
      await expect(window.locator('html')).toHaveAttribute('lang', 'en')
      const home = sidebar.getByRole('link', { name: 'Home', exact: true })
      await expect(home).toHaveAttribute('aria-current', 'page')
      await window.emulateMedia({ reducedMotion: 'no-preference' })
      await expect(async () => {
        await home.hover()
        await expect(home.locator('.nav-house-door')).toHaveCSS('animation-name', 'nav-door-open', {
          timeout: 1_000,
        })
      }).toPass({ timeout: 10_000 })
      await window.emulateMedia({ reducedMotion: 'reduce' })
      await expect(home.locator('.nav-house-door')).toHaveCSS('animation-name', 'none')
      await window.getByRole('button', { name: 'Get Started' }).click()
      await expect(window.getByRole('heading', { name: 'Students', exact: true })).toBeFocused()
      await expect(window.getByRole('button', { name: 'Continue' })).toBeDisabled()
      await window.getByRole('link', { name: 'View Dashboard' }).click()
      await expect(window.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
      await expect(window.getByRole('heading', { name: 'Import status' })).toBeVisible()
      await expect(window.getByRole('heading', { name: 'Last scheduling result' })).toBeVisible()

      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'open-help')
      })
      await expect(window.getByRole('heading', { name: 'Help', exact: true })).toBeVisible()
      await window.getByText('Preparing Input Files', { exact: true }).click()
      await expect(window.getByText('Classroom_01;40', { exact: false })).toBeVisible()

      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'open-import')
      })
      const importStatus = await window.evaluate(() => globalThis.window.api.getImportStatus())
      if (!importStatus.ok && importStatus.error.code === 'NOT_IMPLEMENTED') {
        await expect(window.getByText(/temporarily unavailable/i)).toBeVisible()
      }
      const students = window.locator('[data-category="students"]')
      await expect(students.getByRole('button', { name: 'Choose file' })).toBeEnabled()
      await students
        .locator('input[type="file"]')
        .setInputFiles(path.join(PROJECT_ROOT, 'data', 'sampleData_AllStudents.csv'))
      await expect(
        students.getByRole('alert').or(students.locator('[data-status="accepted"]')),
      ).toBeVisible()
      await expect(window.getByRole('link', { name: 'Go to scheduling' })).toHaveCount(0)
      expect(pageErrors).toEqual([])
    } finally {
      await app.close()
    }
  })
})

/** One Electron window of the built app, in English, collecting uncaught page errors. */
interface AppSession {
  app: ElectronApplication
  page: Page
  pageErrors: string[]
}

async function launchApp(profileDir: string): Promise<AppSession> {
  const app = await electron.launch({
    args: [...SANDBOX_ARGS, PROJECT_ROOT, `--user-data-dir=${profileDir}`],
    env: { ...process.env, NODE_ENV: 'production' },
  })
  const page = await app.firstWindow()
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  const skipOnboarding = page.getByTestId('onboarding-skip')
  await expect(skipOnboarding).toBeVisible()
  await skipOnboarding.click()
  await expect(skipOnboarding).toBeHidden()
  await page.locator('.exam-sidebar label').filter({ hasText: /^EN$/ }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  return { app, page, pageErrors }
}

async function openPage(page: Page, name: string, heading = name) {
  if (name === 'Dashboard') {
    // the dashboard is opened from the home page, not from the sidebar
    await page.locator('.exam-sidebar').getByRole('link', { name: 'Home', exact: true }).click()
    await page.getByRole('link', { name: 'View Dashboard' }).click()
  } else {
    await page.locator('.exam-sidebar').getByRole('link', { name, exact: true }).click()
  }
  await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
}

type Category = 'students' | 'courses' | 'classrooms' | 'attendance'

/** Imports each file on its card of the Import Data page and waits until it is accepted. */
async function importFiles(page: Page, files: Record<Category, string>) {
  await openPage(page, 'Import Data')
  for (const [category, file] of Object.entries(files)) {
    const card = page.locator(`[data-category="${category}"]`)
    await expect(card.getByRole('button', { name: 'Choose file' })).toBeEnabled()
    await card.locator('input[type="file"]').setInputFiles(file)
    await expect(card.locator('[data-status="accepted"]')).toBeVisible()
  }
  await page.getByRole('link', { name: 'Go to scheduling' }).click()
  await page.locator('[data-date]').first().click()
  await page.locator('[data-date]').nth(12).click()
}

function progressStatus(page: Page, phase: string) {
  return page.getByRole('status').filter({ hasText: `Scheduling · ${phase}` })
}

/**
 * Round trip to the renderer's main thread. A long-running task there (a blocked UI) delays
 * it. Unlike requestAnimationFrame it is not throttled when the window is in the background.
 */
async function rendererDelayMs(page: Page): Promise<number> {
  const start = Date.now()
  await page.evaluate(() => document.title)
  return Date.now() - start
}

// SRS Section 7, checks 2 to 5, on the sample data. One app session runs the import and the
// schedule once; each check is a test of its own.
test.describe.serial('sample data: import, generate and inspect the four views', () => {
  let session: AppSession
  let result: SchedulerRunResponse
  let schedule: ScheduleDto

  test.beforeAll(async () => {
    const testInfo = test.info()
    session = await launchApp(testInfo.outputPath('electron-profile'))
  })

  test.afterAll(async () => {
    await session?.app.close()
  })

  test('imports the four sample files and generates a schedule', async () => {
    const { page } = session
    await page.getByRole('button', { name: 'Get Started' }).click()
    for (const category of ['students', 'courses', 'classrooms', 'attendance'] as const) {
      const card = page.locator('[data-category="' + category + '"]')
      await card.locator('input[type=file]').setInputFiles(SAMPLE_FILES[category])
      if (category !== 'attendance') await page.getByRole('button', { name: 'Continue' }).click()
    }
    await expect(page.getByRole('heading', { name: 'Daily Sessions', exact: true })).toBeVisible()
    const generate = page.getByRole('button', { name: 'Generate Schedule' })
    await page.locator('[data-date]').first().click()
    await page.locator('[data-date]').nth(4).click()
    await generate.click()
    await expect(page.getByText(/The solver needs 7 days, 6 slots per day/)).toBeVisible()
    await expect(page.locator('#daily-slot-matrix')).toHaveCount(0)
    await page
      .getByRole('group', { name: 'Slots per day' })
      .getByRole('button', { name: '6' })
      .click()
    await expect(generate).toBeDisabled()
    await page
      .getByRole('group', { name: 'Slots per day' })
      .getByRole('button', { name: '4' })
      .click()
    await page.locator('[data-date]').first().click()
    await page.locator('[data-date]').nth(12).click()
    const start = await page.locator('[data-date]').first().getAttribute('data-date')
    const end = await page.locator('[data-date]').nth(12).getAttribute('data-date')
    if (!start || !end) throw Error('Missing calendar dates')
    await generate.click()
    await expect(page.getByText('Schedule generated.', { exact: true })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.locator('#daily-slot-matrix')).toBeVisible()
    // The schedule as the app's IPC returns it. The engine is deterministic, so this is the
    // schedule the views show; the course view test below compares them row by row.
    const response = await page.evaluate(
      ({ start, end }) =>
        globalThis.window.api.runScheduler({
          daysCount: 13,
          slotsPerDay: 4,
          period: { start, end, skipWeekends: false },
        }),
      { start, end },
    )
    if (!response.ok) throw new Error(`Scheduling failed: ${response.error.message}`)
    result = response.data
    expect(result.success).toBe(true)
    schedule = result.schedule!
    expect([schedule.daysCount, schedule.slotsPerDay]).toEqual([13, 4])
    expect(new Set(schedule.assignments.map((exam) => exam.courseId)).size).toBe(
      SAMPLE_COUNTS.courses,
    )
    expect(result.studentIds).toHaveLength(SAMPLE_COUNTS.students)

    await openPage(page, 'Dashboard')
    await expect(
      page.locator('[data-status="accepted"]', { hasText: 'Schedule generated' }),
    ).toBeVisible()
  })

  test('Overview counts unassigned sample rooms and updates with the session', async () => {
    const { page } = session
    await openPage(page, 'Overview')
    await expect(page.locator('[data-building="other"]')).toHaveCount(0)
    await expect(page.getByText('No buildings configured')).toBeVisible()
    const other = page.getByTestId('unassigned-detail')
    await expect(other).toBeVisible()
    for (const slot of [0, 1]) {
      await page.locator('#campus-slot').selectOption(String(slot))
      const occupied = new Set(
        schedule.assignments
          .filter((a) => a.timeSlot.dayIndex === 0 && a.timeSlot.slotIndex === slot)
          .map((a) => a.classroomId),
      )
      await expect(other).toContainText(occupied.size + ' / ' + result.classrooms.length)
      await other.click()
      const modal = page.getByTestId('campus-details')
      await expect(modal.locator('tbody tr')).toHaveCount(result.classrooms.length)
      await expect(modal).toContainText(scheduleDate(schedule, 0, 'en', 'full'))
      await page.keyboard.press('Escape')
    }
    expect(session.pageErrors).toEqual([])
  })
  test('creates, renames, restores and removes a five-floor campus without losing the schedule', async () => {
    const { page } = session
    const dialog = page.getByTestId('building-manager')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const click = (name: string) => dialog.getByRole('button', { name, exact: true }).click()
    await button('+ Create building').click()
    await page.locator('#building-name').fill('Building 1')
    await page.locator('#building-count').fill('5')
    await expect(dialog.locator('[data-floor]')).toHaveCount(5)
    await click('Next')
    for (const id of ['Classroom_01', 'Classroom_02'])
      await dialog.getByRole('checkbox', { name: id }).check()
    await dialog.locator('[data-floor="4"]').click()
    await click('Next')
    await expect(dialog.locator('dl')).toContainText('80')
    await click('Save')
    await expect(page.locator('[data-building="Building 1"]')).toContainText('/ 2')
    await button('Manage Buildings').click()
    await click('Edit')
    await page.locator('#building-name').fill('Science')
    await click('Next')
    await click('Next')
    await click('Save')
    await expect(page.locator('[data-building="Science"]')).toContainText('/ 2')
    await button('Manage Buildings').click()
    await dialog.getByRole('button', { name: /Use Izmir/ }).click()
    await expect(dialog).toContainText('10 unassigned classrooms')
    await dialog.getByLabel('Classroom_01 · Building').selectOption('M')
    await dialog.getByLabel('Classroom_01 · Floor').selectOption('4')
    await click('Apply preset')
    await expect(page.locator('[data-building=M]')).toContainText('/ 1')
    await openPage(page, 'Settings')
    await page.getByRole('tab', { name: 'Campus configuration' }).click()
    await button('Remove preset').click()
    await click('Remove preset')
    await openPage(page, 'Overview')
    await expect(page.locator('[data-building="Science"]')).toContainText('/ 2')
    await button('Manage Buildings').click()
    await click('Remove building · Science')
    await click('Remove building')
    await expect(page.getByText('No buildings configured')).toBeVisible()
    await expect(page.getByTestId('unassigned-detail')).toContainText('/ 10')
  })
  test('SRS 7.2: no student has more than two exams on any day', () => {
    expect(studentsOverDailyLimit(schedule)).toEqual([])
  })

  test('SRS 7.3: no student has exams in the same slot or in adjacent slots', () => {
    expect(studentsInSameOrAdjacentSlots(schedule)).toEqual([])
  })

  test('SRS 7.4: no classroom exceeds its capacity or hosts overlapping exams', () => {
    expect(classroomProblems(result)).toEqual([])
  })

  test('SRS 7.5: selecting a student shows exactly their exams, or that they have none', async () => {
    const { page } = session
    await openPage(page, 'Students', 'Student Schedules')
    const search = page.locator('#student-search')
    await expect(search).toHaveValue('')
    const rows = page.locator('#student-timetable tbody tr')
    await expect(rows).toHaveCount(0)

    await search.fill('017')
    await search.press('ArrowDown')
    await search.press('Enter')
    const expected = schedule.assignments
      .filter((exam) => exam.studentIds.includes('Std_ID_017'))
      .map((exam) => [
        exam.courseId,
        scheduleDate(schedule, exam.timeSlot.dayIndex, 'en'),
        exam.timeSlot.timeLabel,
        exam.classroomId,
      ])
    expect(expected.length).toBeGreaterThan(0)
    await expect(page.locator('.exam-day li')).toHaveCount(expected.length)
    await expect(page.locator('.exam-day')).toHaveCount(new Set(expected.map((e) => e[1])).size)
    await expect(rows).toHaveCount(expected.length)
    for (const cells of expected) {
      await expect(rows.filter({ hasText: cells[0] })).toContainText(cells.join(''))
    }

    await page.evaluate(() => {
      window.print = () => {
        document.body.dataset.printed = 'true'
      }
    })
    await page.getByRole('button', { name: 'Print timetable' }).click()
    await expect(page.locator('body')).toHaveAttribute('data-printed', 'true')
    await page.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(search).toHaveValue('')
    await expect(rows).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Print timetable' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Show All Students' }).click()
    await page.getByRole('button', { name: 'Std_ID_001', exact: true }).click()
    await expect(page.locator('#student-summary-title')).toBeVisible()
    await page.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(page.locator('main table')).toHaveCount(0)
    await expect(search).toHaveValue('')
    await expect(page.getByRole('button', { name: 'Export All Students' })).toBeEnabled()
    await search.fill('does-not-exist')
    await expect(page.getByText('No student IDs match your search.')).toBeVisible()
    await search.fill('013')
    await page.getByRole('option', { name: 'Std_ID_013' }).click()
    await expect(page.getByText('No exams scheduled for this student.').first()).toBeVisible()
    await expect(page.locator('.exam-day')).toHaveCount(0)
    await expect(page.locator('#student-timetable')).not.toContainText('CourseCode_')
  })

  test('SRS 7.5: the course view lists every course with its day, time and classroom', async () => {
    const { page } = session
    await openPage(page, 'Courses', 'Course Schedule')
    const rows = page.getByRole('region', { name: 'Course Schedule' }).locator('tbody tr')
    await expect(rows).toHaveCount(0)
    await expect(page.locator('#course-details')).toHaveCount(0)
    await page.getByRole('button', { name: 'Show All Courses' }).click()
    await expect(rows).toHaveCount(schedule.assignments.length)
    for (const exam of schedule.assignments) {
      await expect(rows.filter({ hasText: new RegExp(`^${exam.courseId}`) })).toHaveText(
        `${exam.courseId}${scheduleDate(schedule, exam.timeSlot.dayIndex, 'en')}${exam.timeSlot.timeLabel}${exam.classroomId}${exam.studentIds.length}`,
      )
    }

    // selecting a course shows its details
    const course = schedule.assignments[3]
    await rows.getByRole('button', { name: course.courseId, exact: true }).click()
    const details = page.locator('#course-details')
    await expect(details).toContainText(course.courseId)
    await expect(details).toContainText(scheduleDate(schedule, course.timeSlot.dayIndex, 'en'))
    await expect(details).toContainText(course.classroomId)
    await page.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(details).toHaveCount(0)
    await expect(rows).toHaveCount(0)
  })

  test("SRS 7.5: the classroom view shows the selected room's exams in their cells", async () => {
    const { page } = session
    await openPage(page, 'Classrooms', 'Classroom Schedule')
    const classroomId = schedule.assignments[0].classroomId
    await page.locator('#classroom').selectOption(classroomId)
    const rows = page
      .getByRole('region', { name: `Classroom timetable · ${classroomId}` })
      .locator('tbody tr')
    await expect(rows).toHaveCount(schedule.slotsPerDay)
    for (let slot = 0; slot < schedule.slotsPerDay; slot++) {
      for (let day = 0; day < schedule.daysCount; day++) {
        const exams = schedule.assignments.filter(
          (exam) =>
            exam.classroomId === classroomId &&
            exam.timeSlot.dayIndex === day &&
            exam.timeSlot.slotIndex === slot,
        )
        const cell = rows
          .nth(slot)
          .locator('td')
          .nth(day + 1)
        if (exams.length === 0) await expect(cell).toHaveText('Free')
        for (const exam of exams) await expect(cell).toContainText(exam.courseId)
      }
    }
  })

  test('SRS 7.5: the classroom view shows the capacity of the selected room', async () => {
    const { page } = session
    await openPage(page, 'Classrooms', 'Classroom Schedule')
    await expect(page.locator('#classroom-capacity')).toHaveText(
      `Capacity: ${SAMPLE_COUNTS.classroomCapacity}`,
    )
  })

  test('opens entity detail drawer from Courses, Classrooms, and Students and inspects rosters', async () => {
    const { page } = session
    await openPage(page, 'Courses', 'Course Schedule')
    await page.locator('#course-search').fill(schedule.assignments[0].courseId)
    await page.locator('#course-search').press('Enter')
    await page.getByRole('button', { name: 'Open Full Inspector' }).click()
    const drawer = page.getByTestId('entity-detail-drawer')
    await expect(drawer).toBeVisible()
    await expect(drawer).toContainText('Assigned Classrooms & Seated Students')
    await drawer.getByRole('button', { name: 'Close details' }).click()
    await expect(drawer).toBeHidden()

    await openPage(page, 'Settings', 'Settings')
    await expect(page.getByTestId('lexicographic-priority-list')).toBeVisible()
  })

  test('SRS 7.5: the daily view shows every exam and the D-02 label of every slot', async () => {
    const { page } = session
    await openPage(page, 'Daily Sessions')
    await page.getByRole('button', { name: 'All days' }).click()
    await expect(page.locator('[data-exam-slot-card]')).toHaveCount(schedule.assignments.length)
    const matrix = page.locator('[aria-labelledby="daily-matrix-heading"] table').first()
    await expect(matrix.locator('tbody > tr > th')).toHaveText([
      '09:00–11:00',
      '11:30–13:30',
      '14:00–16:00',
      '16:30–18:30',
    ])
    expect(session.pageErrors).toEqual([])
  })
})

test('SRS 7.1: an unsupported or malformed file shows a visible import error', async () => {
  const testInfo = test.info()
  const unsupported = testInfo.outputPath('schedule.xlsx')
  const malformed = testInfo.outputPath('AllClassroomsAndTheirCapacities.csv')
  mkdirSync(path.dirname(unsupported), { recursive: true })
  writeFileSync(unsupported, 'PK\u0003\u0004 not a real workbook')
  writeFileSync(
    malformed,
    'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM\r\nClassroom_01;forty\r\n',
  )
  const { app, page, pageErrors } = await launchApp(testInfo.outputPath('electron-profile'))
  try {
    await openPage(page, 'Import Data')
    const cases: [Category, string, RegExp][] = [
      ['students', unsupported, /Unsupported file type "\.xlsx"/],
      [
        'classrooms',
        malformed,
        /Capacity of Classroom_01 must be a positive integer, found "forty"/,
      ],
    ]
    for (const [category, file, reason] of cases) {
      const card = page.locator(`[data-category="${category}"]`)
      await card.locator('input[type="file"]').setInputFiles(file)
      await expect(card.locator('[data-status="rejected"]')).toHaveText('Rejected')
      await expect(card.locator('.exam-file-issues')).toContainText(reason)
    }
    // Malformed classrooms card reports filename and exact line number (#18)
    const classroomsCard = page.locator('[data-category="classrooms"]')
    await expect(classroomsCard.locator('.exam-file-issues')).toContainText(
      'AllClassroomsAndTheirCapacities.csv:2',
    )
    await expect(page.getByRole('link', { name: 'Go to scheduling' })).toHaveCount(0)

    // Replacing the rejected file with the valid sample accepts it and updates record count (#18)
    await classroomsCard.locator('input[type="file"]').setInputFiles(SAMPLE_FILES.classrooms)
    await expect(classroomsCard.locator('[data-status="accepted"]')).toContainText(
      String(SAMPLE_COUNTS.classrooms),
    )
    await expect(page.getByRole('link', { name: 'Go to scheduling' })).toHaveCount(0)

    // Removing the accepted file returns the card to Missing (#18)
    await classroomsCard.getByRole('button', { name: 'Remove file' }).click()
    await expect(classroomsCard.locator('[data-status="missing"]')).toHaveText('Missing')
    await expect(page.getByRole('link', { name: 'Go to scheduling' })).toHaveCount(0)

    // the app keeps working: the other pages open and no renderer error occurred
    await openPage(page, 'Dashboard')
    await expect(page.locator('[data-status="rejected"]').first()).toBeVisible()
    expect(pageErrors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SR-08 / D3-6: an impossible dataset shows a conflict report instead of an invalid schedule', async () => {
  const testInfo = test.info()
  const tinyRoomFile = testInfo.outputPath('tiny_classrooms.csv')
  mkdirSync(path.dirname(tinyRoomFile), { recursive: true })
  writeFileSync(
    tinyRoomFile,
    'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM\r\nRoom_Tiny;1\r\n',
  )
  const { app, page, pageErrors } = await launchApp(testInfo.outputPath('electron-profile'))
  try {
    await importFiles(page, { ...SAMPLE_FILES, classrooms: tinyRoomFile })
    await page.getByRole('button', { name: 'Generate Schedule' }).click()
    await expect(
      page.getByRole('status').filter({ hasText: 'No valid schedule could be generated' }),
    ).toBeVisible({ timeout: 30_000 })

    // Navigate to Dashboard via the conflict report link and verify real D3-6 reasons are shown
    await page
      .getByRole('link', { name: /Scheduling conflicts/ })
      .first()
      .click()
    const conflicts = page.locator('#schedule-conflicts')
    await expect(conflicts).toBeVisible()
    await expect(conflicts).toContainText('CourseCode_')
    await expect(conflicts).toContainText('Classroom capacity')

    // Help page has Table of Contents and FAQ (#21)
    await openPage(page, 'Help')
    await expect(page.getByTestId('help-toc')).toBeVisible()
    await page
      .getByTestId('help-toc')
      .getByRole('link', { name: /Frequently Asked Questions/ })
      .click()
    await expect(
      page.getByText('Why did the app report "No valid schedule could be generated"?'),
    ).toBeVisible()

    expect(pageErrors).toEqual([])
  } finally {
    await app.close()
  }
})

test('SRS 7.6: the interface stays usable while scheduling, and Cancel stops a run', async () => {
  const testInfo = test.info()
  test.setTimeout(120_000)
  // A generated set whose run takes far longer than the checks below on any machine (D4-6,
  // docs/benchmark.md: the large size, about 18 to 30 s), so they always happen during the
  // run. The run is cancelled, so the test does not wait for it.
  const outDir = testInfo.outputPath('dataset')
  generateDataset({
    students: 3200,
    courses: 160,
    classrooms: 40,
    classroomCapacity: 120,
    coursesPerStudent: 4,
    departments: 16,
    seed: 1,
    outDir,
  })
  const { app, page, pageErrors } = await launchApp(testInfo.outputPath('electron-profile'))
  try {
    await importFiles(page, datasetFiles(outDir))
    const generate = page.getByRole('button', { name: 'Generate Schedule' })
    const cancel = page.getByRole('button', { name: 'Cancel', exact: true })

    // 1. While a run is active, every available page opens and the renderer answers at once.
    await generate.click()
    await expect(cancel).toBeVisible()
    const delays: number[] = []
    for (const [name, heading] of [
      ['Dashboard', 'Dashboard'],
      ['Courses', 'Course Schedule'],
      ['Help', 'Help'],
    ]) {
      await openPage(page, name, heading)
      delays.push(await rendererDelayMs(page))
    }
    await page.getByText('Preparing Input Files', { exact: true }).click()
    await page.mouse.wheel(0, 600)
    delays.push(await rendererDelayMs(page))
    await openPage(page, 'Home', 'Exam Scheduler')
    delays.push(await rendererDelayMs(page))
    // a second run can't start while one is active
    await openPage(page, 'Daily Sessions')
    await expect(generate).toBeDisabled()
    // still the same run: the progress panel and its Cancel button are shown on every page
    await expect(cancel).toBeVisible()
    expect(Math.max(...delays), `renderer delays ${delays.join(', ')} ms`).toBeLessThan(500)

    // 2. Cancel stops the run within a few seconds.
    await cancel.click()
    await expect(progressStatus(page, 'Cancelled')).toBeVisible({ timeout: 5_000 })
    await expect(cancel).toBeHidden()
    await expect(generate).toBeEnabled()

    // 3. A new run starts normally after the cancel, and can be cancelled again.
    await generate.click()
    await expect(cancel).toBeVisible()
    await expect(generate).toBeDisabled()
    await cancel.click()
    await expect(progressStatus(page, 'Cancelled')).toBeVisible({ timeout: 5_000 })
    await expect(generate).toBeEnabled()
    await openPage(page, 'Dashboard')
    expect(pageErrors).toEqual([])
  } finally {
    await app.close()
  }
})

test('first-run onboarding tour leaves imported data intact, persists completion, and replays from Help and menu', async () => {
  const app = await electron.launch({
    args: [
      ...SANDBOX_ARGS,
      PROJECT_ROOT,
      `--user-data-dir=${test.info().outputPath('electron-profile-onboarding')}`,
    ],
    env: { ...process.env, NODE_ENV: 'production' },
  })
  try {
    const page = await app.firstWindow()
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    // First run opens the welcome modal automatically.
    await expect(page.getByTestId('onboarding-welcome-modal')).toBeVisible()
    await page.getByTestId('onboarding-start').click()

    const popover = page.getByTestId('onboarding-popover')
    await expect(popover).toBeVisible()
    await expect(page.getByText('DEMO DATA', { exact: true })).toHaveCount(0)
    await expect(page.getByTestId('onboarding-step-indicator')).toContainText('1 / 7')
    await expect(page.getByTestId('onboarding-back')).toBeDisabled()

    await page.getByTestId('onboarding-next').click()
    await expect(page.getByTestId('onboarding-step-indicator')).toContainText('2 / 7')
    await expect(page.getByTestId('onboarding-back')).toBeEnabled()
    await page.getByTestId('onboarding-back').click()
    await expect(page.getByTestId('onboarding-step-indicator')).toContainText('1 / 7')

    for (let step = 2; step <= 7; step += 1) {
      await page.getByTestId('onboarding-next').click()
      await expect(page.getByTestId('onboarding-step-indicator')).toContainText(`${step} / 7`)
    }

    await page.getByTestId('onboarding-next').click()
    await expect(popover).toBeHidden()
    await expect(page.getByText('DEMO DATA', { exact: true })).toHaveCount(0)
    const completed = await page.evaluate(() =>
      window.localStorage.getItem('exam-scheduler.onboardingCompleted'),
    )
    expect(completed).toBe('true')

    // Real import data was never overwritten by the tour.
    const status = await page.evaluate(() => globalThis.window.api.getImportStatus())
    expect(status.ok).toBe(true)
    if (status.ok) {
      expect(status.data.students.status).toBe('missing')
    }

    // Replay from the Help page button and exit with Escape.
    await page.locator('.exam-sidebar').getByRole('link', { name: 'Yardım', exact: true }).click()
    await expect(page.getByTestId('replay-tour-button')).toBeVisible()
    await page.getByTestId('replay-tour-button').click()
    await expect(popover).toBeVisible()
    await expect(page.getByText('DEMO DATA', { exact: true })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()
    await expect(page.getByText('DEMO DATA', { exact: true })).toHaveCount(0)

    // Replay from the native Help > Show Product Tour menu command.
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'show-tour')
    })
    await expect(popover).toBeVisible()
    await page.getByTestId('onboarding-popover-skip').click()
    await expect(popover).toBeHidden()
    expect(pageErrors).toEqual([])
  } finally {
    await app.close()
  }
})

test('custom campus, manual enrollments, classification and schedule invalidation', async () => {
  const { page, app, pageErrors } = await launchApp(test.info().outputPath('profile'))
  try {
    if (process.platform !== 'darwin')
      expect(
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].isMenuBarVisible(),
        ),
      ).toBe(false)
    for (const state of ['Collapse sidebar', 'Expand sidebar']) {
      const center = await page.locator('.exam-welcome').evaluate((el) => {
        const r = el.getBoundingClientRect()
        const main = el.closest('main')!.getBoundingClientRect()
        return Math.max(
          Math.abs(r.left + r.right - main.left - main.right),
          Math.abs(r.top + r.bottom - main.top - main.bottom),
        )
      })
      expect(center).toBeLessThan(3)
      await page.getByRole('button', { name: state }).click()
    }
    const names = [
      'S101',
      'S102',
      'S302',
      'B201',
      'Z405',
      'X501',
      'Classroom_01',
      'Room 12',
      'LAB-A',
      'Main Hall',
      'ONLINE',
      'CustomRoomName',
    ]
    const roster = ['A-01', '00034', 'u_x9', ...Array.from({ length: 9 }, (_, i) => 'X.' + i)]
    const files = {
      students: ['ALL STUDENTS', ...roster].join('\n'),
      courses: 'ALL COURSES\nBIO101',
      classrooms: ['ALL CLASSROOMS; CAPACITIES', ...names.map((n) => n + ';1')].join('\n'),
      attendance: 'BIO101\n' + JSON.stringify(roster),
    }
    const paths = {} as Record<Category, string>
    for (const key of Object.keys(files) as Category[]) {
      const target = test.info().outputPath(key + '.csv')
      writeFileSync(target, files[key])
      paths[key] = target
    }
    await importFiles(page, paths)
    const generate = page.getByRole('button', { name: 'Generate Schedule' })
    await generate.click()
    await expect(page.locator('#daily-slot-matrix')).toBeVisible()
    await openPage(page, 'Courses', 'Course Schedule')
    await page.getByRole('button', { name: 'Show All Courses' }).click()
    for (const room of names)
      await expect(page.getByRole('button', { name: room, exact: true })).toBeVisible()
    await openPage(page, 'Import Data')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('Edit Imported Data').click()
    const dialog = page.getByRole('dialog')
    const save = dialog.getByRole('button', { name: 'Save', exact: true })
    await button('+ Add Student').click()
    await dialog.getByRole('textbox').fill('A-01')
    await expect(save).toBeDisabled()
    await dialog.getByRole('textbox').fill('N-009')
    await dialog.getByRole('checkbox', { name: 'BIO101' }).check()
    await save.click()
    await expect(page.getByText(/Data changed. Generate/)).toBeVisible()
    await button('+ Add Course').click()
    await dialog.getByRole('textbox').fill('ART-520')
    await dialog.getByRole('searchbox').fill('N-009')
    await dialog.getByRole('checkbox', { name: 'N-009' }).check()
    await save.click()
    await button('+ Add Classroom').click()
    await dialog.getByRole('textbox').first().fill('Studio Hall')
    await dialog.getByRole('spinbutton').fill('20')
    await dialog.getByLabel('Building').fill('North')
    await dialog.getByLabel('Floor').fill('2')
    await save.click()
    await expect(dialog).toHaveCount(0)
    await openPage(page, 'Daily Sessions')
    await expect(page.locator('#daily-slot-matrix')).toHaveCount(0)
    await generate.click()
    await expect(page.locator('#daily-slot-matrix')).toBeVisible()
    await expect(page.getByText(/Data changed. Generate/)).toHaveCount(0)
    await openPage(page, 'Overview')
    for (const name of ['S', 'B', 'Z', 'X', 'North'])
      await expect(page.locator('[data-building="' + name + '"]')).toBeVisible()
    await openPage(page, 'Courses', 'Course Schedule')
    await page.locator('#course-prefix').selectOption('ART')
    await expect(page.locator('#course-details')).toHaveCount(0)
    await button('ART-520').click()
    await expect(page.locator('#course-details')).toContainText('N-009')
    await openPage(page, 'Students', 'Student Schedules')
    await page.locator('#student-search').fill('N-009')
    await page.locator('#student-search').press('Enter')
    await expect(page.locator('#student-timetable')).toContainText('ART-520')
    await expect(page.locator('#student-timetable')).toContainText('BIO101')
    await expect(page.locator('#student-timetable')).toContainText('Studio Hall')
    await openPage(page, 'Import Data')
    await button('Edit Imported Data').click()
    const editor = page.getByTestId('data-editor-panel')
    await editor.getByRole('tab', { name: /Classrooms/ }).click()
    await editor
      .getByRole('row')
      .filter({ hasText: 'S302' })
      .getByRole('button', { name: 'Edit', exact: true })
      .click()
    await expect(dialog.getByLabel('Floor')).toHaveAttribute('placeholder', '3')
    await dialog.getByLabel('Building').fill('South')
    await dialog.getByRole('checkbox').check()
    await save.click()
    await expect(editor.getByRole('row').filter({ hasText: 'S101' })).toContainText('South')
    await openPage(page, 'Overview')
    await expect(page.locator('[data-building="South"] [data-level="3"]')).toBeVisible()
    await expect(page.locator('[data-building="S"]')).toHaveCount(0)
    await openPage(page, 'Classrooms', 'Classroom Schedule')
    await page.locator('[data-filter=building]').selectOption('South')
    await expect(page.locator('#classroom option')).toHaveCount(3)
    expect(pageErrors).toEqual([])
  } finally {
    await app.close()
  }
})
