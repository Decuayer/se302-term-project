/**
 * Playwright configuration of the packaging smoke test (D1-5). It is separate from
 * playwright.config.ts, so `npm run test:e2e` (D6-6) never runs it.
 * Owner: Demir Cücü - D1-5
 */
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/packaging',
  outputDir: 'test-results/packaging',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // No retries: a flaky start of the installed app must be visible, not hidden (#25).
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
})
