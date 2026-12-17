import { describe, expect, it } from 'vitest'
import { getMenuCommandHref } from '../../../src/renderer/hooks/menuCommandRoutes'

describe('getMenuCommandHref', () => {
  it('opens the Help page for open-help', () => {
    expect(getMenuCommandHref('open-help')).toBe('/help')
  })

  it('opens the Import page for open-import', () => {
    expect(getMenuCommandHref('open-import')).toBe('/import')
  })

  it('opens the Settings page for open-settings', () => {
    expect(getMenuCommandHref('open-settings')).toBe('/settings')
  })

  it('ignores open-about, which the main process handles', () => {
    expect(getMenuCommandHref('open-about')).toBeNull()
  })
})
