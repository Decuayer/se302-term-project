import { expect, test } from '@playwright/test'

// Runs on Playwright's bundled Chromium, so it works on any OS and in a Linux CI job. The
// renderer's development server is started by playwright.config.ts (project "demo"); set
// DEMO_BASE_URL to use a server that is already running.
test('development navigation never substitutes sample data', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('exam-studio.language', 'en')
    localStorage.setItem('exam-scheduler.onboardingCompleted', 'true')
  })
  await page.goto('/import/')
  for (const route of ['students', 'courses', 'classrooms', 'daily']) {
    await page.locator('.exam-sidebar a[href^="/' + route + '"]').click()
    await expect(page.locator('[data-empty-state]')).toBeVisible()
    await expect(page.getByRole('button', { name: /Demo Mode|Real Mode/ })).toHaveCount(0)
    await expect(page.locator('[data-exam-slot-card]')).toHaveCount(0)
  }
})
