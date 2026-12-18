import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { NAVIGATION_ITEMS } from '../../../src/renderer/components/Layout/navigation'

describe('seat-map production guard [#23]', () => {
  it('does not include a fictional seat-map route in navigation', () => {
    const hrefs = NAVIGATION_ITEMS.map((item) => item.href)
    expect(hrefs).not.toContain('/seat-map')
    expect(hrefs.some((href) => href.includes('seat'))).toBe(false)
  })

  it('does not include a seat-map Next.js page in production pages', () => {
    const seatMapPage = path.resolve(__dirname, '../../../src/renderer/pages/seat-map.tsx')
    expect(existsSync(seatMapPage)).toBe(false)
  })
})
