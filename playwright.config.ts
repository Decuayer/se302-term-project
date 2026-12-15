/**
 * Playwright configuration for the end-to-end tests (D6-6).
 * - electron: tests/e2e/app.spec.ts drives the built app (npm run build:nopack first).
 * - demo: tests/e2e/demoNavigation.spec.ts runs Demo Mode in Chromium against the renderer's
 *   development server, which Playwright starts itself (webServer below).
 * In CI both run in the `e2e` job of .github/workflows/ci.yml, on Linux under xvfb.
 * Owner: Utku Durmaz - D6-6
 */
import { defineConfig } from '@playwright/test'

/** Port of the renderer development server for the demo project. */
export const DEMO_PORT = 3110

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // No retries: a flaky test must be visible, not hidden (#25). Electron tests run one at a time.
  retries: 0,
  workers: 1,
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'electron', testMatch: 'app.spec.ts' },
    {
      name: 'demo',
      testMatch: 'demoNavigation.spec.ts',
      use: { baseURL: process.env.DEMO_BASE_URL ?? `http://localhost:${DEMO_PORT}` },
    },
  ],
  webServer: process.env.DEMO_BASE_URL
    ? undefined
    : {
        // Demo Mode exists only in development builds (NODE_ENV=development, set by next dev)
        command: `npx next dev src/renderer --port ${DEMO_PORT}`,
        url: `http://localhost:${DEMO_PORT}/import/`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
})
