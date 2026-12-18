/**
 * @file Card.tsx
 * @module renderer/components/ui
 *
 * Responsibility: Standard full-width card container with optional header, body, and footer.
 * Always fills 100% of its grid cell to eliminate right-hand layout gaps.
 */
import type { HTMLAttributes, ReactNode } from 'react'

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'section' | 'div' | 'article' | 'nav'
  padding?: 'none' | 'default'
  children: ReactNode
}

export function Card({
  as: Tag = 'section',
  padding = 'default',
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <Tag
      className={[
        'w-full min-w-0 rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[rgb(255_255_255/96%)] shadow-[var(--shadow-card)]',
        padding === 'default' ? 'grid gap-3 p-[var(--space-card-pad)]' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </Tag>
  )
}

export interface CardHeaderProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  headingId?: string
  className?: string
}

export function CardHeader({
  title,
  description,
  actions,
  headingId,
  className = '',
}: CardHeaderProps) {
  return (
    <div
      className={['flex flex-wrap items-start justify-between gap-3', className]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="min-w-0 flex-1">
        <h2 id={headingId} className="type-card-title">
          {title}
        </h2>
        {description && (
          <p className="type-small mt-0.5 text-[var(--color-ink-muted)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function CardBody({
  className = '',
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div className={['grid min-w-0 gap-3', className].filter(Boolean).join(' ')}>{children}</div>
  )
}

export function CardFooter({
  className = '',
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={[
        'flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-4',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  )
}
