/**
 * @file Sidebar.tsx
 * @module renderer/components/Layout
 *
 * Responsibility: Left navigation between the dashboard, import screen, result views
 * and help.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 * References: architecture.png (Dashboard & Help Menu, Views Container), SRS Sec. 6
 */
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useDemo, useDisplayedSchedule } from '../../demo/DemoProvider'
import { useLanguage } from '../LanguageProvider'
import { LanguageSelector } from '../LanguageSelector'
import { isNavigationAvailable, NAVIGATION_ITEMS, type NavigationItem } from './navigation'
import { SidebarIcon } from './SidebarIcon'

const primaryItems = NAVIGATION_ITEMS.filter(
  (item) => item.label !== 'help' && item.label !== 'settings',
)
const utilityItems = NAVIGATION_ITEMS.filter(
  (item) => item.label === 'settings' || item.label === 'help',
)

export function Sidebar() {
  const { pathname } = useRouter()
  const { demo } = useDemo()
  const schedule = useDisplayedSchedule()
  const { text } = useLanguage()

  function renderItem(item: NavigationItem) {
    const current = item.href === pathname ? 'page' : undefined
    const content = (
      <>
        <SidebarIcon name={item.icon} />
        <span>{text[item.label]}</span>
      </>
    )

    return (
      <li key={item.href}>
        {isNavigationAvailable(item, schedule, demo !== null) ? (
          <Link href={item.href} className="exam-nav-item" aria-current={current}>
            {content}
          </Link>
        ) : (
          <span className="exam-nav-item" role="link" aria-disabled="true" aria-current={current}>
            {content}
          </span>
        )}
      </li>
    )
  }

  return (
    <aside className="exam-sidebar">
      <Link href="/home" className="exam-brand" aria-label={`Exam Scheduler · ${text.home}`}>
        <Image src="/brand/ieu-logo-tr-2.png" alt={text.university} width={68} height={48} />
        <span>
          Exam <strong>Scheduler</strong>
        </span>
      </Link>
      <nav className="exam-navigation" aria-label={text.navigation}>
        <ul className="exam-navigation-primary">{primaryItems.map(renderItem)}</ul>
        <ul className="exam-navigation-utility">{utilityItems.map(renderItem)}</ul>
      </nav>
      <LanguageSelector />
    </aside>
  )
}
