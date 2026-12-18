/**
 * @file Sidebar.tsx
 * @module renderer/components/Layout
 *
 * Responsibility: Left navigation between Home, Import, the four result views, Settings,
 * and Help, with a collapsible icon-only mode for compact windows.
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

interface SidebarProps {
  collapsed?: boolean
  onToggleCollapse?: () => void
}

export function Sidebar({ collapsed = false, onToggleCollapse }: SidebarProps) {
  const { pathname } = useRouter()
  const { demo } = useDemo()
  const schedule = useDisplayedSchedule()
  const { language, text } = useLanguage()

  const toggleLabel = collapsed
    ? language === 'tr'
      ? 'Yan menüyü genişlet'
      : 'Expand sidebar'
    : language === 'tr'
      ? 'Yan menüyü daralt'
      : 'Collapse sidebar'

  function renderItem(item: NavigationItem) {
    const current = item.href === pathname ? 'page' : undefined
    const labelText = text[item.label]
    const content = (
      <>
        <SidebarIcon name={item.icon} />
        <span className={collapsed ? 'sr-only' : 'truncate'}>{labelText}</span>
      </>
    )

    return (
      <li key={item.href} data-tour-nav={item.label}>
        {isNavigationAvailable(item, schedule, demo !== null) ? (
          <Link
            href={item.href}
            className="exam-nav-item"
            aria-current={current}
            title={collapsed ? labelText : undefined}
          >
            {content}
          </Link>
        ) : (
          <span
            className="exam-nav-item"
            role="link"
            aria-disabled="true"
            aria-current={current}
            title={labelText}
          >
            {content}
          </span>
        )}
      </li>
    )
  }

  return (
    <aside className="exam-sidebar" data-tour="sidebar">
      <div className="exam-sidebar-top">
        <Link
          href="/home"
          className="exam-brand"
          aria-label={`Exam Scheduler · ${text.home}`}
          title={collapsed ? `Exam Scheduler · ${text.home}` : undefined}
        >
          <Image src="/brand/ieu-logo-tr-2.png" alt={text.university} width={40} height={36} />
          {!collapsed && (
            <span className="leading-tight">
              Exam <strong>Scheduler</strong>
            </span>
          )}
        </Link>
        {onToggleCollapse && (
          <button
            type="button"
            className="exam-sidebar-toggle"
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            title={toggleLabel}
            onClick={onToggleCollapse}
          >
            <svg
              width={16}
              height={16}
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {collapsed ? <path d="M6 3.5 10.5 8 6 12.5" /> : <path d="M10 3.5 5.5 8 10 12.5" />}
            </svg>
          </button>
        )}
      </div>
      <nav className="exam-navigation" aria-label={text.navigation}>
        <ul className="exam-navigation-primary">{primaryItems.map(renderItem)}</ul>
        <ul className="exam-navigation-utility">{utilityItems.map(renderItem)}</ul>
      </nav>
      <LanguageSelector />
    </aside>
  )
}
