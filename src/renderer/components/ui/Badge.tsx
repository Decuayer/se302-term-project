/**
 * @file Badge.tsx
 * @module renderer/components/ui
 *
 * Responsibility: Status badges and tags (file statuses, daily x/2 exam counter,
 * split-room indicators, counts) using semantic design-system tokens.
 */
import type { HTMLAttributes, ReactNode } from 'react'
import type { FileStatus } from '../../../shared/ipcTypes'

export type BadgeVariant = 'neutral' | 'success' | 'warning' | 'error' | 'info' | 'accent'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  dot?: boolean
  status?: FileStatus
  children: ReactNode
}

const VARIANT_STYLES: Record<BadgeVariant, string> = {
  neutral:
    'border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] text-[var(--color-ink-secondary)]',
  success:
    'border-[var(--color-success-200)] bg-[var(--color-success-50)] text-[var(--color-success-700)]',
  warning:
    'border-[var(--color-warning-200)] bg-[var(--color-warning-50)] text-[var(--color-warning-800)]',
  error: 'border-[var(--color-error-200)] bg-[var(--color-error-50)] text-[var(--color-error-700)]',
  info: 'border-[var(--color-info-200)] bg-[var(--color-info-50)] text-[var(--color-info-700)]',
  accent:
    'border-[var(--color-accent-200)] bg-[var(--color-accent-100)] text-[var(--color-accent-700)]',
}

export function statusToBadgeVariant(status?: FileStatus): BadgeVariant {
  switch (status) {
    case 'accepted':
      return 'success'
    case 'rejected':
      return 'error'
    case 'selected':
      return 'warning'
    default:
      return 'neutral'
  }
}

export function Badge({
  variant = 'neutral',
  dot = false,
  status,
  className = '',
  children,
  ...props
}: BadgeProps) {
  const effectiveVariant = status ? statusToBadgeVariant(status) : variant
  return (
    <span
      data-status={status}
      className={[
        'inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-xs font-semibold leading-snug whitespace-nowrap',
        VARIANT_STYLES[effectiveVariant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {dot && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />}
      {children}
    </span>
  )
}
