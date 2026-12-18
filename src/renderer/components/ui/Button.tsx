/**
 * @file Button.tsx
 * @module renderer/components/ui
 *
 * Responsibility: Standard button and link-button primitives enforcing design-system
 * variants (primary, secondary, ghost, danger), sizes (sm, md), loading/disabled states,
 * and consistent focus rings.
 */
import Link, { type LinkProps } from 'next/link'
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: ReactNode
}

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] font-semibold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-700)] disabled:cursor-not-allowed'

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'border border-[var(--color-accent-500)] bg-[var(--color-accent-500)] text-[var(--exam-orange-ink)] hover:border-[var(--color-accent-400)] hover:bg-[var(--color-accent-400)] disabled:border-[var(--color-border-default)] disabled:bg-[var(--color-surface-muted)] disabled:text-[var(--color-ink-muted)]',
  secondary:
    'border border-[var(--color-border-default)] bg-[var(--color-surface-card)] text-[var(--color-primary-900)] hover:border-[var(--color-primary-500)] hover:bg-[var(--color-primary-50)] disabled:border-[var(--color-border-subtle)] disabled:bg-[var(--color-surface-muted)] disabled:text-[var(--color-ink-muted)]',
  ghost:
    'border border-transparent bg-transparent text-[var(--color-primary-900)] hover:bg-[var(--color-primary-50)] disabled:text-[var(--color-ink-muted)]',
  danger:
    'border border-[var(--color-error-200)] bg-[var(--color-surface-card)] text-[var(--color-error-700)] hover:border-[var(--color-error-700)] hover:bg-[var(--color-error-50)] disabled:border-[var(--color-border-subtle)] disabled:bg-[var(--color-surface-muted)] disabled:text-[var(--color-ink-muted)]',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-8 px-3 py-1.5 text-xs',
  md: 'min-h-10 px-4 py-2 text-sm',
}

export function buttonClasses(
  variant: ButtonVariant = 'secondary',
  size: ButtonSize = 'md',
  className = '',
): string {
  return [BASE_CLASSES, VARIANT_CLASSES[variant], SIZE_CLASSES[size], className]
    .filter(Boolean)
    .join(' ')
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    icon,
    disabled,
    className = '',
    type = 'button',
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className)}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : (
        icon && <span aria-hidden="true">{icon}</span>
      )}
      {children}
    </button>
  )
})

export interface LinkButtonProps extends LinkProps {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  className?: string
  children: ReactNode
}

export function LinkButton({
  variant = 'secondary',
  size = 'md',
  icon,
  className = '',
  children,
  ...props
}: LinkButtonProps) {
  return (
    <Link className={buttonClasses(variant, size, className)} {...props}>
      {icon && <span aria-hidden="true">{icon}</span>}
      {children}
    </Link>
  )
}
