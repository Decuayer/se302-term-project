/**
 * @file useMenuCommands.ts
 * @module renderer/hooks
 *
 * Responsibility: Subscribes to native menu commands (window.api.onMenuCommand) and
 * navigates to the matching page: Help > User Guide opens /help/, File > Import Data
 * opens /import/. Does nothing outside Electron, where window.api is undefined.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-2
 * References: SRS FR-14, Sec. 6 step 6
 */
import Router from 'next/router'
import { useEffect } from 'react'
import { getMenuCommandHref } from './menuCommandRoutes'

export function useMenuCommands(handlers?: { onShowTour?: () => void }): void {
  const onShowTour = handlers?.onShowTour
  useEffect(() => {
    // window.api only exists when the page runs inside Electron with the preload script.
    const api = typeof window === 'undefined' ? undefined : window.api
    if (!api) return undefined

    return api.onMenuCommand((command) => {
      if (command === 'show-tour') {
        onShowTour?.()
        return
      }
      const href = getMenuCommandHref(command)
      if (href) void Router.push(href)
    })
  }, [onShowTour])
}
