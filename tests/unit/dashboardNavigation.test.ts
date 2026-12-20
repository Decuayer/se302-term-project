import { describe, expect, it } from 'vitest'
import {
  isNavigationAvailable,
  NAVIGATION_ITEMS,
} from '../../src/renderer/components/Layout/navigation'
import type { ScheduleDto } from '../../src/shared/ipcTypes'

describe('D5-1 navigation', () => {
  it('lists all nine routes in the existing user flow including settings', () => {
    expect(NAVIGATION_ITEMS.map(({ href }) => href)).toEqual([
      '/home',
      '/overview',
      '/import',
      '/students',
      '/courses',
      '/classrooms',
      '/daily',
      '/settings',
      '/help',
    ])
  })

  it('keeps implemented empty-state views accessible before a real schedule exists', () => {
    expect(
      NAVIGATION_ITEMS.filter((item) => isNavigationAvailable(item, null)).map(({ href }) => href),
    ).toEqual([
      '/home',
      '/overview',
      '/import',
      '/students',
      '/courses',
      '/classrooms',
      '/daily',
      '/settings',
      '/help',
    ])
  })

  it('keeps the daily matrix available when a real schedule exists', () => {
    const schedule: ScheduleDto = { daysCount: 5, slotsPerDay: 4, assignments: [] }
    expect(
      NAVIGATION_ITEMS.filter((item) => isNavigationAvailable(item, schedule)).map(
        ({ href }) => href,
      ),
    ).toEqual([
      '/home',
      '/overview',
      '/import',
      '/students',
      '/courses',
      '/classrooms',
      '/daily',
      '/settings',
      '/help',
    ])
  })

  it('opens demo-compatible result pages before a sample schedule is generated', () => {
    const available = NAVIGATION_ITEMS.filter((item) =>
      isNavigationAvailable(item, null, true),
    ).map(({ href }) => href)

    expect(available).toEqual([
      '/home',
      '/overview',
      '/import',
      '/students',
      '/courses',
      '/classrooms',
      '/daily',
      '/settings',
      '/help',
    ])
  })
})
