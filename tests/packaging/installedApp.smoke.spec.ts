/**
 * Packaging smoke test: drives the installed Exam Scheduler, not the source tree. It stands
 * in for a first check on a clean machine (NFR-01, NFR-06) and covers the automated part of
 * #27. It is not the feature E2E suite, which is tests/e2e (D6-6).
 *
 * Usage: PACKAGED_APP_EXE=<path to the installed executable> npm run test:packaging
 * CI installs the NSIS installer first, see .github/workflows/windows-package.yml.
 *
 * Owner: Demir Cücü - D1-5
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { ScheduleConstraintValidator } from '../../src/core/constraints/ScheduleConstraintValidator'
import { Classroom } from '../../src/core/models/Classroom'
import { Schedule } from '../../src/core/models/Schedule'

const PROJECT_ROOT = path.resolve(import.meta.dirname, '../..')
const PRODUCT_NAME = 'Exam Scheduler'
const { version } = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')) as {
  version: string
}

const SAMPLE_FILES = [
  { category: 'students', file: 'sampleData_AllStudents.csv', records: 250 },
  { category: 'courses', file: 'sampleData_AllCourses.csv', records: 20 },
  { category: 'classrooms', file: 'sampleData_AllClassroomsAndTheirCapacities.csv', records: 10 },
  { category: 'attendance', file: 'sampleData_AllAttendanceLists.csv', records: 20 },
] as const

// One app for the whole file: each test continues from the state the previous one left.
test.describe.configure({ mode: 'serial' })

let app: ElectronApplication
let page: Page
const pageErrors: string[] = []
let rendererCrashed = false

/** Clicks an item of the native menu; Playwright can't reach native menus itself. */
async function clickMenuItem(menu: string, item: string): Promise<void> {
  await app.evaluate(
    ({ Menu }, [menuLabel, itemLabel]) => {
      const target = Menu.getApplicationMenu()
        ?.items.find((entry) => entry.label === menuLabel)
        ?.submenu?.items.find((entry) => entry.label === itemLabel)
      if (!target) throw new Error(`No menu item ${menuLabel} > ${itemLabel}`)
      target.click()
    },
    [menu, item],
  )
}

test.beforeAll(async () => {
  const executablePath = process.env.PACKAGED_APP_EXE
  if (!executablePath) throw new Error('Set PACKAGED_APP_EXE to the installed executable.')

  // Users have no NODE_ENV, so the packaged app must not depend on it.
  const env = { ...process.env } as Record<string, string>
  delete env.NODE_ENV

  app = await electron.launch({
    executablePath,
    args: [`--user-data-dir=${test.info().outputPath('profile')}`],
    env,
  })
  page = await app.firstWindow()
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('crash', () => {
    rendererCrashed = true
  })
})

test.afterEach(async () => {
  const testInfo = test.info()
  if (testInfo.status === testInfo.expectedStatus || !page || page.isClosed()) return
  await testInfo.attach('window', { body: await page.screenshot(), contentType: 'image/png' })
})

test.afterAll(async () => {
  await app?.close()
})

test('opens the window with the product name in the title', async () => {
  await expect(page.getByRole('heading', { name: PRODUCT_NAME, level: 1 })).toBeVisible()
  await expect(page).toHaveTitle(new RegExp(` - ${PRODUCT_NAME}$`))

  // Dismiss the first-run onboarding welcome modal if shown on a clean user profile.
  const onboardingSkip = page.getByTestId('onboarding-skip')
  await expect(onboardingSkip).toBeVisible({ timeout: 15_000 })
  await onboardingSkip.click()
  await expect(onboardingSkip).toBeHidden()

  // The static HTML is visible before React handles clicks, so repeat the click until the
  // language really changes (a likely source of flaky runs, see #25).
  await expect(async () => {
    await page.locator('.exam-sidebar label').filter({ hasText: /^EN$/ }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en', { timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
})

test('runs from app.asar with the released version', async () => {
  const info = await app.evaluate(({ app: electronApp }) => {
    const { existsSync } = process.getBuiltinModule('node:fs')
    const appPath = electronApp.getAppPath()
    return {
      packaged: electronApp.isPackaged,
      name: electronApp.getName(),
      version: electronApp.getVersion(),
      appPath,
      workerInAsar: existsSync(`${appPath}/app/schedulerWorker.js`),
      unpacked: existsSync(`${appPath}.unpacked`),
    }
  })
  expect(info).toMatchObject({
    packaged: true,
    name: PRODUCT_NAME,
    version,
    workerInAsar: true,
    unpacked: false,
  })
  expect(path.basename(info.appPath)).toBe('app.asar')
})

test('exposes only window.api to the page', async () => {
  const globals = await page.evaluate(() => ({
    api: typeof Reflect.get(globalThis, 'api'),
    require: typeof Reflect.get(globalThis, 'require'),
    process: typeof Reflect.get(globalThis, 'process'),
    module: typeof Reflect.get(globalThis, 'module'),
  }))
  expect(globals).toEqual({
    api: 'object',
    require: 'undefined',
    process: 'undefined',
    module: 'undefined',
  })
})

test('has the File, View and Help menus without development items', async () => {
  const menus = await app.evaluate(({ Menu }) =>
    (Menu.getApplicationMenu()?.items ?? [])
      // macOS adds the application menu in front (local runs only).
      .filter((menu) => menu.role?.toLowerCase() !== 'appmenu')
      .map((menu) => ({
        label: menu.label,
        items: menu.submenu?.items.map((item) => item.label || item.type) ?? [],
        roles: menu.submenu?.items.map((item) => item.role?.toLowerCase() ?? '') ?? [],
      })),
  )
  expect(menus.map((menu) => menu.label)).toEqual(['File', 'View', 'Help'])
  const [file, view, help] = menus
  expect(file.items).toEqual(['Import Data…', 'Settings…', 'separator', 'Exit'])
  expect(view.roles).not.toContain('reload')
  expect(view.roles).not.toContain('toggledevtools')
  expect(help.items).toEqual([
    'User Guide',
    'Show Product Tour',
    'separator',
    `About ${PRODUCT_NAME}`,
  ])
})

test('opens the user guide and the About dialog from the Help menu', async () => {
  await clickMenuItem('Help', 'User Guide')
  await expect(page.getByRole('heading', { name: 'Help', exact: true })).toBeVisible()

  // A native dialog would block the run, so record its content instead of showing it.
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = ((...args: unknown[]) => {
      Reflect.set(globalThis, 'aboutDialog', args.at(-1))
      return Promise.resolve({ response: 0, checkboxChecked: false })
    }) as typeof dialog.showMessageBox
  })
  await clickMenuItem('Help', `About ${PRODUCT_NAME}`)
  const about = await app.evaluate(
    () => Reflect.get(globalThis, 'aboutDialog') as { message: string; detail: string },
  )
  expect(about.message).toBe(PRODUCT_NAME)
  expect(about.detail.split('\n')).toContain(`Version ${version}`)
})

test('accepts the four sample files', async () => {
  await clickMenuItem('File', 'Import Data…')
  for (const { category, file, records } of SAMPLE_FILES) {
    const card = page.locator(`[data-category="${category}"]`)
    await expect(card.getByRole('button', { name: 'Choose file' })).toBeEnabled()
    await card.locator('input[type="file"]').setInputFiles(path.join(PROJECT_ROOT, 'data', file))
    await expect(card.locator('[data-status="accepted"]')).toContainText(String(records))
  }
})

test('generates a validated schedule for the sample data', async () => {
  await page.getByRole('link', { name: 'Go to scheduling' }).click()
  await page.locator('[data-date]').first().click()
  await page.locator('[data-date]').nth(12).click()
  const generate = page.getByRole('button', { name: 'Generate Schedule' })
  await generate.click()
  await expect(page.getByRole('status').filter({ hasText: 'Scheduling · Complete' })).toBeVisible()
  await expect(page.locator('#daily-slot-matrix')).toBeVisible()
  // The direct IPC check below independently exercises legacy numeric relaxation.

  // The schedule comes from the engine inside the worker thread, which audits it before it
  // returns success (SR-08). A worker that can't be loaded from app.asar would give
  // WORKER_CRASHED instead.
  const result = await page.evaluate(() =>
    globalThis.window.api.runScheduler({ daysCount: 5, slotsPerDay: 4 }),
  )
  if (!result.ok) throw new Error(`Scheduling failed: ${result.error.message}`)
  expect(result.data).toMatchObject({
    success: true,
    conflictReport: null,
    errorMessage: null,
    schedule: { daysCount: 7, slotsPerDay: 6 },
  })
  expect(result.data.relaxationsApplied.at(-1)).toMatchObject({ daysCount: 7, slotsPerDay: 6 })
  // every sample course is placed exactly once (none needs a split across rooms)
  const courseIds = result.data.schedule?.assignments.map((exam) => exam.courseId) ?? []
  expect(courseIds).toHaveLength(20)
  expect(new Set(courseIds).size).toBe(20)

  // The schedule the packaged app returned breaks no hard rule (SR-01 to SR-05).
  const { schedule, classrooms } = result.data
  if (!schedule) throw new Error('A successful run must return a schedule')
  const violations = new ScheduleConstraintValidator().validateFullSchedule(
    new Schedule(schedule.daysCount, schedule.slotsPerDay, schedule.assignments),
    [],
    classrooms.map((room) => new Classroom(room.classroomId, room.capacity)),
  )
  expect(violations).toEqual([])

  expect(rendererCrashed).toBe(false)
  expect(pageErrors).toEqual([])
  expect(app.process().exitCode).toBeNull()
})
