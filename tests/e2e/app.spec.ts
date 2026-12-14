/**
 * End-to-end tests driving the packaged Electron app with Playwright.
 * Owner: Utku Durmaz - D6-6
 * Covers the acceptance checks in SRS Section 7. Un-skip each test as the features land.
 * Requires a production build first: npm run build:nopack
 */
import path from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'

// Launch from the project root so app.getAppPath() matches the packaged layout
// (launching app/main.js directly makes electron-serve look in app/app).
const PROJECT_ROOT = path.resolve(import.meta.dirname, '../..')

test.describe('Exam Scheduler', () => {
  test('opens Exam Scheduler and retains access to the dashboard during setup', async () => {
    const app = await electron.launch({
      args: [PROJECT_ROOT, `--user-data-dir=${test.info().outputPath('electron-profile')}`],
      env: { ...process.env, NODE_ENV: 'production' },
    })
    try {
      const window = await app.firstWindow()
      const pageErrors: string[] = []
      window.on('pageerror', (error) => pageErrors.push(error.message))
      const sidebar = window.locator('.exam-sidebar')
      await expect(window.getByRole('heading', { name: 'Exam Scheduler' })).toBeVisible()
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
        await expect(window.getByText(/backend import service.*D2-4/)).toBeVisible()
      }
      const students = window.locator('[data-category="students"]')
      await expect(students.getByRole('button', { name: 'Choose file' })).toBeEnabled()
      await students
        .locator('input[type="file"]')
        .setInputFiles(path.join(PROJECT_ROOT, 'data', 'sampleData_AllStudents.csv'))
      await expect(
        students.getByRole('alert').or(students.locator('[data-status="accepted"]')),
      ).toBeVisible()
      await expect(window.getByRole('button', { name: 'Generate Schedule' })).toBeDisabled()
      expect(pageErrors).toEqual([])
    } finally {
      await app.close()
    }
  })

  test.skip('imports the four sample files and generates a schedule', async () => {
    // TODO [D6-6 | Utku Durmaz]: Import data/*.csv, click Generate Schedule, assert success and check
    // the Students, Courses, Classrooms and Daily Slots views (SRS Sec. 7).
  })

  test.skip('shows a visible error for an unsupported file', async () => {
    // TODO [D6-6 | Utku Durmaz]: Import an invalid file and assert the card shows "rejected" with a
    // readable reason (SRS Sec. 7, NFR-03).
  })

  test.skip('keeps the interface usable while scheduling', async () => {
    // TODO [D6-6 | Utku Durmaz]: Start a run and navigate between pages while progress is shown
    // (NFR-02).
  })
})
