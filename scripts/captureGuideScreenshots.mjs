/* global document, window, Image */
/**
 * @file captureGuideScreenshots.mjs
 *
 * Captures clean, sample-data screenshots of every Exam Scheduler screen in EN and TR
 * via Playwright + Electron and stores them as optimized WebP images under
 * src/renderer/public/guide/{en,tr}/ for the offline Help user guide.
 *
 * Usage:
 *   npm run build:nopack && npm run docs:screenshots
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron as electron } from '@playwright/test'

const PROJECT_ROOT = process.cwd()
const PUBLIC_GUIDE_DIR = path.join(PROJECT_ROOT, 'src', 'renderer', 'public', 'guide')
const SANDBOX_ARGS = process.platform === 'linux' ? ['--no-sandbox'] : []

const SAMPLE_FILES = {
  students: path.join(PROJECT_ROOT, 'data', 'sampleData_AllStudents.csv'),
  courses: path.join(PROJECT_ROOT, 'data', 'sampleData_AllCourses.csv'),
  classrooms: path.join(PROJECT_ROOT, 'data', 'sampleData_AllClassroomsAndTheirCapacities.csv'),
  attendance: path.join(PROJECT_ROOT, 'data', 'sampleData_AllAttendanceLists.csv'),
}

const GUIDE_SCREENS = [
  { slug: 'home', path: '/home' },
  { slug: 'dashboard', path: '/dashboard' },
  { slug: 'import', path: '/import' },
  { slug: 'students', path: '/students' },
  { slug: 'courses', path: '/courses' },
  { slug: 'classrooms', path: '/classrooms' },
  { slug: 'daily', path: '/daily' },
  { slug: 'settings', path: '/settings' },
]

async function pngBufferToWebp(page, pngBuffer, quality = 0.84) {
  const base64Png = pngBuffer.toString('base64')
  const webpDataUrl = await page.evaluate(
    async ({ dataUrl, q }) => {
      const img = new Image()
      await new Promise((resolve, reject) => {
        img.onload = resolve
        img.onerror = reject
        img.src = dataUrl
      })
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return canvas.toDataURL('image/webp', q)
    },
    { dataUrl: `data:image/png;base64,${base64Png}`, q: quality },
  )
  return Buffer.from(webpDataUrl.replace(/^data:image\/webp;base64,/, ''), 'base64')
}

async function navigateTo(page, routePath) {
  await page.evaluate((p) => {
    const nextRouter = window.next?.router
    if (nextRouter) return nextRouter.push(p)
    window.location.href = `app://-${p}`
    return undefined
  }, routePath)
  await page.waitForTimeout(300)
}

async function main() {
  const profileDir = mkdtempSync(path.join(tmpdir(), 'exam-guide-shots-'))
  const app = await electron.launch({
    args: [...SANDBOX_ARGS, PROJECT_ROOT, `--user-data-dir=${profileDir}`],
    env: { ...process.env, NODE_ENV: 'production' },
  })
  try {
    const page = await app.firstWindow()
    await page.waitForSelector('.exam-sidebar', { timeout: 20_000 })

    // Dismiss first-run onboarding if present
    const skipTour = page.locator('[data-testid="onboarding-skip"]')
    try {
      await skipTour.waitFor({ state: 'visible', timeout: 3_000 })
      await skipTour.click()
      await skipTour.waitFor({ state: 'hidden', timeout: 3_000 })
    } catch {
      // Onboarding was not shown
    }

    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.setContentSize(1280, 800)
    })
    await page.waitForTimeout(150)

    // Switch to EN, import sample data and generate schedule
    await page.locator('.exam-sidebar label').filter({ hasText: /^EN$/ }).click()
    await page.waitForFunction(() => document.documentElement.lang === 'en')
    await navigateTo(page, '/import')

    for (const [cat, filePath] of Object.entries(SAMPLE_FILES)) {
      const card = page.locator(`[data-category="${cat}"]`)
      await card.locator('input[type="file"]').setInputFiles(filePath)
      await card.locator('[data-status="accepted"]').waitFor({ state: 'visible', timeout: 15_000 })
    }
    await navigateTo(page, '/daily')
    await page.locator('[data-date]').first().click()
    await page.locator('[data-date]').nth(12).click()
    await page.getByRole('button', { name: /Generate Schedule/i }).click()
    await page
      .getByRole('status')
      .filter({ hasText: /Complete/i })
      .waitFor({ state: 'visible', timeout: 30_000 })

    // Dismiss the progress banner and toasts for clean documentation screenshots
    const closeButtons = page.locator('button[aria-label="Dismiss notification"]')
    const closeCount = await closeButtons.count()
    for (let i = 0; i < closeCount; i++) {
      await closeButtons
        .first()
        .click()
        .catch(() => {})
    }

    for (const lang of ['en', 'tr']) {
      const langDir = path.join(PUBLIC_GUIDE_DIR, lang)
      mkdirSync(langDir, { recursive: true })
      const label = lang === 'en' ? /^EN$/ : /^TR$/
      await page.locator('.exam-sidebar label').filter({ hasText: label }).click()
      await page.waitForFunction((l) => document.documentElement.lang === l, lang)
      // Move pointer away from sidebar items so no stray hover highlight appears
      await page.mouse.move(10, 10)
      await page.waitForTimeout(150)

      for (const screen of GUIDE_SCREENS) {
        await navigateTo(page, screen.path)
        if (screen.slug === 'students') {
          const search = page.locator('#student-search')
          await search.fill('Std_ID_017')
          await search.press('Enter')
        }
        await page.mouse.move(10, 10)
        await page.waitForTimeout(150)
        const png = await page.screenshot({ type: 'png' })
        const webp = await pngBufferToWebp(page, png, 0.84)
        const dest = path.join(langDir, `${screen.slug}.webp`)
        writeFileSync(dest, webp)
        console.log(
          `Saved ${path.relative(PROJECT_ROOT, dest)} (${Math.round(webp.length / 1024)} KB)`,
        )
      }
    }
  } finally {
    await app.close()
    rmSync(profileDir, { recursive: true, force: true })
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
