/**
 * @file AppLayout.tsx
 * @module renderer/components/Layout
 *
 * Responsibility: Application shell shared by every page: sidebar, content area,
 * scheduling progress bar and toast area.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 * References: architecture.png (Views Container), SRS Sec. 6, NFR-04
 */
import { useRouter } from 'next/router'
import { useEffect, useRef, type ReactNode } from 'react'
import { DemoBanner } from '../../demo/DemoControls'
import { useDemo } from '../../demo/DemoProvider'
import { EntityDetailProvider } from '../EntityDetailDrawer'
import { SchedulerProgress } from '../SchedulerProgress'
import { ToastContainer } from '../Toast'
import { useMenuCommands } from '../../hooks/useMenuCommands'
import { useAppStore } from '../../store/useAppStore'
import { Sidebar } from './Sidebar'

interface AppLayoutProps {
  children: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  const { events } = useRouter()
  const { demo } = useDemo()
  const workspace = useRef<HTMLElement>(null)
  const settingsLoaded = useAppStore((state) => state.settingsLoaded)
  const loadSettings = useAppStore((state) => state.loadSettings)
  useMenuCommands()

  useEffect(() => {
    if (!settingsLoaded) void loadSettings()
  }, [settingsLoaded, loadSettings])

  useEffect(() => {
    let frame = 0
    const focusPage = (_url: string, { shallow }: { shallow: boolean }) => {
      if (shallow) return

      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const container = workspace.current
        if (container) {
          container.scrollTop = 0
          const heading = container.querySelector('h1[tabindex="-1"]')
          if (heading instanceof HTMLElement) heading.focus({ preventScroll: true })
        }
      })
    }

    events.on('routeChangeComplete', focusPage)
    return () => {
      events.off('routeChangeComplete', focusPage)
      cancelAnimationFrame(frame)
    }
  }, [events])

  return (
    <EntityDetailProvider>
      <div className="exam-shell">
        <Sidebar />
        <main className="exam-workspace" ref={workspace}>
          {demo ? <DemoBanner /> : <SchedulerProgress />}
          {children}
        </main>
        {!demo && <ToastContainer />}
      </div>
    </EntityDetailProvider>
  )
}
