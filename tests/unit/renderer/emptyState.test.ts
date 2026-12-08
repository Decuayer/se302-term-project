/**
 * The four result views must render the same shared empty-state card before a schedule
 * exists, so they cannot drift apart again (D5-3).
 */
import { resolve } from 'node:path'
import { createElement, type ComponentType, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { useAppStore } from '../../../src/renderer/store/useAppStore'

// The root tsconfig has no JSX setting, so the .tsx modules are loaded by path at run time
// (vitest compiles them). Their types are checked by the renderer typecheck.
const RENDERER = resolve(__dirname, '../../../src/renderer')
async function load<T>(path: string): Promise<T> {
  return (await import(resolve(RENDERER, path))) as T
}

interface EmptyStateProps {
  title: string
  message: string
  action?: ReactNode
}
let EmptyState: ComponentType<EmptyStateProps>
let DemoProvider: ComponentType<{ children: ReactNode }>
const pages: [string, ComponentType][] = []

beforeAll(async () => {
  ;({ EmptyState } = await load<{ EmptyState: typeof EmptyState }>('components/EmptyState.tsx'))
  ;({ DemoProvider } = await load<{ DemoProvider: typeof DemoProvider }>('demo/DemoProvider.tsx'))
  for (const [name, file] of [
    ['Students', 'pages/students.tsx'],
    ['Courses', 'pages/courses.tsx'],
    ['Classrooms', 'pages/classrooms.tsx'],
    ['Daily Slots', 'pages/daily.tsx'],
  ]) {
    pages.push([name, (await load<{ default: ComponentType }>(file)).default])
  }
})

function render(Page: ComponentType): string {
  return renderToStaticMarkup(createElement(DemoProvider, { children: createElement(Page) }))
}

/** The opening tags of every element marked as the shared empty-state card. */
function emptyStateCards(html: string): string[] {
  return html.match(/<section[^>]*data-empty-state[^>]*>/g) ?? []
}

describe('shared empty-state card [D5-3]', () => {
  it('is used by all four result pages when no schedule exists', () => {
    expect(pages.map(([name]) => name)).toEqual([
      'Students',
      'Courses',
      'Classrooms',
      'Daily Slots',
    ])
    useAppStore.setState({ schedule: null })
    for (const [name, Page] of pages) {
      const html = render(Page)
      const cards = emptyStateCards(html)
      expect(cards, name).toHaveLength(1)
      expect(cards[0], name).toContain('class="exam-panel exam-glass"')
      // the card keeps the existing TR text and the Import Data link
      expect(html, name).toContain('<h2>Henüz bir sınav çizelgesi oluşturulmadı</h2>')
      expect(html, name).toMatch(/<a class="exam-text-link justify-self-start" href="\/import\/?">/)
    }
  })

  it('renders the same markup on every page', () => {
    useAppStore.setState({ schedule: null })
    const cards = pages.map(([, Page]) => emptyStateCards(render(Page))[0])
    expect(new Set(cards).size).toBe(1)
  })

  it('shows a custom action instead of the Import Data link', () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        title: 'Title',
        message: 'Message',
        action: createElement('button', { type: 'button' }, 'Load'),
      }),
    )
    expect(html).toContain('<button type="button">Load</button>')
    expect(html).not.toContain('href="/import')
  })
})
