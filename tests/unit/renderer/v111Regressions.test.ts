/**
 * Regression tests for v1.1.1 installer QA findings:
 * - Dashboard displays timeout / IPC run errors instead of "No scheduling run yet." (Test 03 / 25)
 * - FileStatusCard native file picker accepts both .csv and .txt files (Test 17)
 */
import { resolve } from 'node:path'
import { createElement, type ComponentType, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { useAppStore } from '../../../src/renderer/store/useAppStore'

const RENDERER = resolve(__dirname, '../../../src/renderer')
let DashboardPage: ComponentType
let FileStatusCard: ComponentType<{ category: string; availabilityId: string }>
let DemoProvider: ComponentType<{ children: ReactNode }>
let LanguageProvider: ComponentType<{ children: ReactNode }>

beforeAll(async () => {
  DashboardPage = (
    (await import(resolve(RENDERER, 'pages/dashboard.tsx'))) as { default: ComponentType }
  ).default
  ;({ FileStatusCard } = (await import(resolve(RENDERER, 'components/FileStatusCard.tsx'))) as {
    FileStatusCard: typeof FileStatusCard
  })
  ;({ DemoProvider } = (await import(resolve(RENDERER, 'demo/DemoProvider.tsx'))) as {
    DemoProvider: typeof DemoProvider
  })
  ;({ LanguageProvider } = (await import(resolve(RENDERER, 'components/LanguageProvider.tsx'))) as {
    LanguageProvider: typeof LanguageProvider
  })
})

const initialState = useAppStore.getInitialState()
const {
  lastResult: initialResult,
  lastRunError: initialRunError,
  schedule: initialSchedule,
} = initialState

afterAll(() => {
  Object.assign(initialState, {
    lastResult: initialResult,
    lastRunError: initialRunError,
    schedule: initialSchedule,
  })
})

describe('v1.1.1 UI regressions', () => {
  it('shows the localized timeout failure on Dashboard instead of "no run yet" (Test 03 / 25)', () => {
    Object.assign(initialState, {
      lastResult: null,
      schedule: null,
      lastRunError: {
        code: 'TIMEOUT',
        message: 'The scheduler did not finish within 60 seconds and was stopped.',
      },
    })

    const html = renderToStaticMarkup(
      createElement(LanguageProvider, {
        children: createElement(DemoProvider, { children: createElement(DashboardPage) }),
      }),
    )

    expect(html).not.toContain('Henüz bir çizelgeleme çalıştırılmadı.')
    expect(html).not.toContain('No scheduling run yet.')
    expect(html).toContain('60 saniye içinde tamamlanamadı ve durduruldu.')
    expect(html).toContain('Başarısız')
  })

  it('allows both .csv and .txt files in the native file picker input (Test 17)', () => {
    const html = renderToStaticMarkup(
      createElement(LanguageProvider, {
        children: createElement(FileStatusCard, {
          category: 'students',
          availabilityId: 'import-file-availability',
        }),
      }),
    )

    expect(html).toContain('type="file"')
    expect(html).toContain('accept=".csv,.txt"')
  })
})
