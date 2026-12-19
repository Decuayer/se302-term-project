/**
 * @file AppLayout.tsx
 * @module renderer/components/Layout
 *
 * Responsibility: Application shell shared by every page: collapsible sidebar,
 * unified content container, scheduling progress banner,
 * first-run product tour, and toast stack.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 * References: architecture.png (Views Container), SRS Sec. 6, NFR-04
 */
import { useRouter } from 'next/router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMenuCommands } from '../../hooks/useMenuCommands'
import { useAppStore } from '../../store/useAppStore'
import { EntityDetailProvider } from '../EntityDetailDrawer'
import { OnboardingProvider, useOnboarding } from '../Onboarding/ProductTour'
import { SchedulerProgress } from '../SchedulerProgress'
import { ToastContainer } from '../Toast'
import { Alert } from '../ui'
import { useLanguage } from '../LanguageProvider'
import { Sidebar } from './Sidebar'

interface AppLayoutProps {
  children: ReactNode
}

function AppShell({ children }: AppLayoutProps) {
  const stale = useAppStore((s) => s.stale)
  const { text } = useLanguage()
  const { events } = useRouter()
  const { startTour } = useOnboarding()
  const workspace = useRef<HTMLElement>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const settingsLoaded = useAppStore((state) => state.settingsLoaded)
  const loadSettings = useAppStore((state) => state.loadSettings)
  useMenuCommands({ onShowTour: startTour })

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
      <div className="exam-shell" data-sidebar-collapsed={sidebarCollapsed ? 'true' : 'false'}>
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((value) => !value)}
        />
        <main className="exam-workspace" ref={workspace}>
          <div className="exam-container">
            <SchedulerProgress />
            {stale && <Alert variant="warning" message={text.lookup.stale} />}
            {children}
          </div>
        </main>
        <ToastContainer />
      </div>
    </EntityDetailProvider>
  )
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <OnboardingProvider>
      <AppShell>{children}</AppShell>
    </OnboardingProvider>
  )
}
