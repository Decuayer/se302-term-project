/**
 * @file Alert.tsx
 * @module renderer/components/ui
 *
 * Responsibility: Standard inline message / banner block for errors, warnings, info,
 * and success states (including Demo Mode banner, scheduler status, and file-card errors).
 * Supports an icon, title, message, optional action, optional dismiss button, and optional
 * collapsible technical details disclosure.
 */
import type { ReactNode } from 'react'

export type AlertVariant = 'info' | 'success' | 'warning' | 'error'

export interface AlertProps {
  variant?: AlertVariant
  title?: ReactNode
  message?: ReactNode
  action?: ReactNode
  technicalDetails?: string
  technicalDetailsLabel?: string
  onDismiss?: () => void
  dismissLabel?: string
  role?: 'alert' | 'status' | 'region'
  className?: string
  children?: ReactNode
}

const VARIANT_CLASSES: Record<AlertVariant, string> = {
  info: 'border-[var(--color-info-200)] bg-[var(--color-info-50)] text-[var(--color-ink-primary)]',
  success:
    'border-[var(--color-success-200)] bg-[var(--color-success-50)] text-[var(--color-ink-primary)]',
  warning:
    'border-[var(--color-accent-200)] bg-[var(--color-accent-50)] text-[var(--color-ink-primary)]',
  error:
    'border-[var(--color-error-200)] bg-[var(--color-error-50)] text-[var(--color-ink-primary)]',
}

const ICON_COLORS: Record<AlertVariant, string> = {
  info: 'text-[var(--color-info-700)]',
  success: 'text-[var(--color-success-700)]',
  warning: 'text-[var(--color-accent-700)]',
  error: 'text-[var(--color-error-700)]',
}

function AlertIcon({ variant }: { variant: AlertVariant }) {
  const cls = `h-5 w-5 shrink-0 ${ICON_COLORS[variant]}`
  if (variant === 'success') {
    return (
      <svg
        className={cls}
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        aria-hidden="true"
      >
        <circle cx="10" cy="10" r="8" />
        <path d="M6.5 10.2 8.8 12.5 13.8 7.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (variant === 'error') {
    return (
      <svg
        className={cls}
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        aria-hidden="true"
      >
        <circle cx="10" cy="10" r="8" />
        <path d="M10 6.5v4.5M10 13.75h.01" strokeLinecap="round" />
      </svg>
    )
  }
  if (variant === 'warning') {
    return (
      <svg
        className={cls}
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        aria-hidden="true"
      >
        <path d="M10 2.5 18 16.5H2L10 2.5Z" strokeLinejoin="round" />
        <path d="M10 8v3.75M10 14.25h.01" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg
      className={cls}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="8" />
      <path d="M10 9v4.5M10 6.5h.01" strokeLinecap="round" />
    </svg>
  )
}

export function Alert({
  variant = 'info',
  title,
  message,
  action,
  technicalDetails,
  technicalDetailsLabel = 'Technical details',
  onDismiss,
  dismissLabel = 'Dismiss',
  role,
  className = '',
  children,
}: AlertProps) {
  const effectiveRole = role ?? (variant === 'error' ? 'alert' : 'status')

  return (
    <div
      role={effectiveRole}
      className={[
        'w-full min-w-0 rounded-[var(--radius-card)] border px-4 py-3 text-sm shadow-[var(--shadow-card)]',
        VARIANT_CLASSES[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5">
          <AlertIcon variant={variant} />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          {title && <p className="font-semibold text-[var(--color-primary-900)]">{title}</p>}
          {message && (
            <p className="text-[var(--color-ink-secondary)] wrap-break-word">{message}</p>
          )}
          {children}
          {technicalDetails && (
            <details className="mt-1.5 text-xs text-[var(--color-ink-muted)]">
              <summary className="cursor-pointer font-semibold hover:text-[var(--color-primary-900)]">
                {technicalDetailsLabel}
              </summary>
              <p className="mt-1 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 font-mono text-xs text-[var(--color-ink-secondary)] wrap-break-word">
                {technicalDetails}
              </p>
            </details>
          )}
        </div>
        {(action || onDismiss) && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {action}
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label={dismissLabel}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] text-[var(--color-ink-muted)] transition-colors hover:bg-black/5 hover:text-[var(--color-ink-primary)]"
              >
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
