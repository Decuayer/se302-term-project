import { useAppStore } from '../store/useAppStore'
import { importCategories } from '../content/messages'
/**
 * @file EmptyState.tsx
 * @module renderer/components
 *
 * Responsibility: The "No schedule has been generated" card shown by the result views
 * (Students, Courses, Classrooms, Daily Slots) before a schedule exists. One shared
 * component keeps the four cards identical (NFR-04).
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-3
 */
import Link from 'next/link'
import type { ReactNode } from 'react'
import { useLanguage } from './LanguageProvider'

interface EmptyStateProps {
  title: string
  message: string
  /** Replaces the default "Import Data" link, e.g. with the Demo Mode load button. */
  action?: ReactNode
}

export function EmptyState({ title, message, action }: EmptyStateProps) {
  const { text } = useLanguage()
  const ready = useAppStore((state) =>
    importCategories.every((id) => state.importStatus?.[id].status === 'accepted'),
  )
  return (
    <section className="exam-panel exam-glass" data-empty-state="">
      <h2>{title}</h2>
      <p className="type-small text-[var(--color-ink-secondary)]">{message}</p>
      {action ?? (
        <Link href={ready ? '/daily' : '/import'} className="exam-text-link justify-self-start">
          {ready ? text.finish : text.importData}
        </Link>
      )}
    </section>
  )
}
