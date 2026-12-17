/**
 * @file menuCommandRoutes.ts
 * @module renderer/hooks
 *
 * Responsibility: Maps native menu commands to the page they open. The hrefs are
 * taken from NAVIGATION_ITEMS (matched by SRS requirement), so the menu and the
 * sidebar always point to the same pages.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-2
 * References: SRS FR-14, Sec. 6 step 6
 */
import type { MenuCommand } from '../../shared/ipcTypes'
import { NAVIGATION_ITEMS } from '../components/Layout/navigation'

/** SRS requirement of the navigation item each renderer-handled command opens. */
const COMMAND_REQUIREMENTS: Partial<Record<MenuCommand, string>> = {
  'open-help': 'FR-14',
  'open-import': 'FR-05..FR-08',
  'open-settings': 'Settings',
}

/** Returns the page href for a menu command, or null when the renderer does not handle it. */
export function getMenuCommandHref(command: MenuCommand): string | null {
  const requirement = COMMAND_REQUIREMENTS[command]
  if (!requirement) return null
  return NAVIGATION_ITEMS.find((item) => item.requirement === requirement)?.href ?? null
}
