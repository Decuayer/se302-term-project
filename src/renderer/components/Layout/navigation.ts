/**
 * @file navigation.ts
 * @module renderer/components/Layout
 *
 * Responsibility: Navigation entries shown in the sidebar, in the order of the user
 * flow (SRS Sec. 6): dashboard, import, the four result views, help.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 */

import type { ScheduleDto } from '../../../shared/ipcTypes'

export type SidebarIconName =
  'home' | 'overview' | 'import' | 'courses' | 'rooms' | 'students' | 'matrix' | 'settings' | 'help'

export interface NavigationItem {
  href: string
  label:
    | 'home'
    | 'overview'
    | 'importData'
    | 'students'
    | 'courses'
    | 'classrooms'
    | 'daily'
    | 'settings'
    | 'help'
  icon: SidebarIconName
  requiresSchedule?: true
  /** The page can explain an absent real schedule instead of being gated. */
  availableWithoutSchedule?: true
  /** The page is safe to open while Demo Mode is active, before a sample result exists. */
  demoCompatible?: true
  /** Keep planned routes visible without presenting them as available features. */
  implemented?: false
  /** SRS requirement the screen fulfils. */
  requirement: string
}

export const NAVIGATION_ITEMS: NavigationItem[] = [
  { href: '/home', label: 'home', icon: 'home', requirement: 'Sec. 6' },
  { href: '/overview', label: 'overview', icon: 'overview', requirement: 'Campus overview' },
  { href: '/import', label: 'importData', icon: 'import', requirement: 'FR-05..FR-08' },
  {
    href: '/students',
    requiresSchedule: true,
    availableWithoutSchedule: true,
    demoCompatible: true,
    label: 'students',
    icon: 'students',
    requirement: 'FR-10',
  },
  {
    href: '/courses',
    requiresSchedule: true,
    availableWithoutSchedule: true,
    demoCompatible: true,
    label: 'courses',
    icon: 'courses',
    requirement: 'FR-11',
  },
  {
    href: '/classrooms',
    requiresSchedule: true,
    availableWithoutSchedule: true,
    demoCompatible: true,
    label: 'classrooms',
    icon: 'rooms',
    requirement: 'FR-12',
  },
  {
    href: '/daily',
    availableWithoutSchedule: true,
    requiresSchedule: true,
    demoCompatible: true,
    label: 'daily',
    icon: 'matrix',
    requirement: 'FR-13',
  },
  { href: '/settings', label: 'settings', icon: 'settings', requirement: 'Settings' },
  { href: '/help', label: 'help', icon: 'help', requirement: 'FR-14' },
]

export function isNavigationAvailable(
  item: NavigationItem,
  schedule: ScheduleDto | null,
  demoMode = false,
): boolean {
  if (item.implemented === false) return false
  if (!item.requiresSchedule) return true
  if (demoMode && item.demoCompatible) return true
  return schedule !== null || item.availableWithoutSchedule === true
}
