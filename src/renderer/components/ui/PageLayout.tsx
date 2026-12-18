/**
 * @file PageLayout.tsx
 * @module renderer/components/ui
 *
 * Responsibility: Unified page scaffold with title, optional description, optional right-aligned
 * actions, and responsive content grid. Used by every page so widths, padding, and gaps are
 * identical across the entire application.
 */
import type { ReactNode } from 'react'

export interface PageLayoutProps {
  title?: string
  description?: string
  actions?: ReactNode
  className?: string
  children: ReactNode
}

export function PageLayout({
  title,
  description,
  actions,
  className = '',
  children,
}: PageLayoutProps) {
  return (
    <div className={['grid w-full min-w-0 gap-5', className].filter(Boolean).join(' ')}>
      {title && (
        <header className="exam-page-header">
          <div className="min-w-0 flex-1">
            <h1 className="type-page-title" tabIndex={-1}>
              {title}
            </h1>
            {description && (
              <p className="type-small mt-1 text-[var(--color-ink-muted)]">{description}</p>
            )}
          </div>
          {actions && (
            <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>
          )}
        </header>
      )}
      <div className="grid w-full min-w-0 gap-5">{children}</div>
    </div>
  )
}
