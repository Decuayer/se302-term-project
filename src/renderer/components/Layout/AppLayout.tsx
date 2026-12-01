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
import type { ReactNode } from 'react'
import { SchedulerProgress } from '../SchedulerProgress'
import { ToastContainer } from '../Toast'
import { useMenuCommands } from '../../hooks/useMenuCommands'
import { Sidebar } from './Sidebar'

interface AppLayoutProps {
  children: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  useMenuCommands()
  return (
    <div className="exam-shell">
      <Sidebar />
      <main className="exam-workspace">
        <SchedulerProgress />
        {children}
      </main>
      <ToastContainer />
    </div>
  )
}
