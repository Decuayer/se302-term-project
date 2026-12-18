/**
 * @file PageHeader.tsx
 * @module renderer/components
 *
 * Responsibility: Consistent title, subtitle, and optional right-aligned action bar
 * at the top of every screen (NFR-04).
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 */
import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  subtitle?: string
  actions?: ReactNode
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="exam-page-header">
      <div className="min-w-0 flex-1">
        <h1 className="type-page-title" tabIndex={-1}>
          {title}
        </h1>
        {subtitle ? (
          <p className="type-small mt-1 text-[var(--color-ink-muted)]">{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>
      ) : null}
    </header>
  )
}
