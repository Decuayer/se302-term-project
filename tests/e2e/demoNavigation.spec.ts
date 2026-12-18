import { expect, test } from '@playwright/test'

// Runs on Playwright's bundled Chromium, so it works on any OS and in a Linux CI job. The
// renderer's development server is started by playwright.config.ts (project "demo"); set
// DEMO_BASE_URL to use a server that is already running.
test.describe('Demo navigation', () => {
  test('keeps Demo Mode active and opens demo-compatible result pages', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('exam-studio.language', 'en')
      localStorage.setItem('exam-scheduler.onboardingCompleted', 'true')
      const printWindow = globalThis as typeof globalThis & {
        __printCalls: number
        print: () => void
      }
      printWindow.__printCalls = 0
      printWindow.print = () => {
        printWindow.__printCalls += 1
      }
    })
    await page.goto('/import/')
    await expect(
      page.getByText('Open the desktop app to import files and check their status.'),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Demo Mode', exact: true }).click()
    await expect(page.getByText('DEMO DATA', { exact: true })).toBeVisible()

    const sidebar = page.locator('.exam-sidebar')
    await expect(sidebar.getByRole('link', { name: 'Students', exact: true })).toBeEnabled()
    await sidebar.getByRole('link', { name: 'Students', exact: true }).click()

    await expect(page).toHaveURL(/\/students\/?$/)
    await expect(page.getByText('DEMO DATA', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Demo Mode', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await sidebar.getByRole('link', { name: 'Courses', exact: true }).click()
    await expect(page).toHaveURL(/\/courses\/?$/)
    await expect(page.getByText('DEMO DATA', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Load sample timetable' })).toBeVisible()

    await sidebar.getByRole('link', { name: 'Classrooms', exact: true }).click()
    await expect(page).toHaveURL(/\/classrooms\/?$/)
    await expect(page.getByText('DEMO DATA', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Load sample timetable' })).toBeVisible()

    await sidebar.getByRole('link', { name: 'Daily Slots', exact: true }).click()
    await expect(page).toHaveURL(/\/daily\/?$/)
    await expect(page.getByText('DEMO DATA', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Load sample timetable' }).click()
    await expect(page.getByRole('heading', { name: 'Daily exam timetable' })).toBeVisible()
    const exam = page.locator('[data-exam-slot-card]').first()
    await exam.click()
    await expect(exam).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('heading', { name: /Course details/ })).toBeVisible()
    await page.getByLabel('Exam day').selectOption('0')
    await expect(page.getByRole('columnheader', { name: 'Day 1' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Day 2' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Print', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Compact Print' }).click()
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('[data-print-mode="compact"]')).toBeVisible()
    await expect(page.locator('[data-print-mode="compact"] li')).toHaveCount(4)
    await expect(sidebar).toBeHidden()

    await page.emulateMedia({ media: 'screen' })
    await page.getByLabel('Exam day').selectOption('all')
    await page.getByRole('button', { name: 'Print', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Readable Print' }).click()
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('[data-print-mode="readable"] li')).toHaveCount(20)
    await expect(page.getByText('DEMO DATA', { exact: true }).last()).toBeVisible()
    await expect
      .poll(() =>
        page.evaluate(
          () => (globalThis as typeof globalThis & { __printCalls: number }).__printCalls,
        ),
      )
      .toBe(2)

    await page.emulateMedia({ media: 'screen' })
    await sidebar.getByRole('link', { name: 'Students', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Daily calendar' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Student ID', exact: true })).toBeEnabled()
    await sidebar.getByRole('link', { name: 'Courses', exact: true }).click()
    await expect(page.getByLabel('Select course')).toBeEnabled()
    await expect(page.locator('table tbody tr')).toHaveCount(20)
    await page.getByRole('button', { name: 'CourseCode_20', exact: true }).click()
    await expect(page.locator('#course-details')).toContainText('CourseCode_20')
    await expect(page.locator('#course-details')).toContainText('Classroom_10')
    await sidebar.getByRole('link', { name: 'Classrooms', exact: true }).click()
    const room = page.getByRole('combobox', { name: 'Classroom', exact: true })
    await room.selectOption('Classroom_01')
    const firstSlot = page.getByRole('row').filter({ hasText: '09:00' })
    await expect(firstSlot.getByRole('cell').nth(1)).toContainText('CourseCode_01')
    await expect(firstSlot.getByRole('cell').nth(1)).toContainText('40 / 40 students')
    await room.selectOption('Classroom_05')
    await expect(firstSlot.getByRole('cell').nth(1)).not.toContainText('CourseCode_01')
    await expect(firstSlot.getByRole('cell').nth(2)).toContainText('CourseCode_05')
    await sidebar.getByRole('radio', { name: 'Türkçe' }).check({ force: true })
    await expect(page.getByRole('heading', { name: 'Derslik Sınav Çizelgesi' })).toBeVisible()
    await expect(firstSlot.getByRole('cell').nth(2)).toContainText('40 / 40 öğrenci')
    await sidebar.getByRole('radio', { name: 'English' }).check({ force: true })
    await sidebar.getByRole('link', { name: 'Daily Slots', exact: true }).click()
    await page.getByRole('button', { name: 'Return to Real Mode' }).click()
    await expect(page.getByText('DEMO DATA', { exact: true })).toHaveCount(0)
    await expect(
      page.getByRole('heading', { name: 'No schedule has been generated' }),
    ).toBeVisible()
    await expect(sidebar.getByRole('link', { name: 'Students', exact: true })).toBeEnabled()
    await expect(sidebar.getByRole('link', { name: 'Daily Slots', exact: true })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await sidebar.getByRole('radio', { name: 'Türkçe' }).check({ force: true })
    await expect(page.getByRole('heading', { name: 'Günlük Oturum Tablosu' })).toBeVisible()
  })
})
