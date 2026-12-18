/**
 * @file FormControls.tsx
 * @module renderer/components/ui
 *
 * Responsibility: Unified form inputs, selects, checkboxes, and FormField wrappers with
 * consistent labels, units, helper text, error states, and focus rings.
 */
import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'

export const CONTROL_BASE_CLASSES =
  'min-h-10 w-full rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-card)] px-3 py-2 text-sm text-[var(--color-ink-primary)] placeholder:text-[var(--color-ink-muted)] transition-colors focus-visible:border-[var(--color-primary-700)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-primary-700)] disabled:cursor-not-allowed disabled:bg-[var(--color-surface-muted)] disabled:text-[var(--color-ink-muted)]'

export interface FormFieldProps {
  label: string
  htmlFor?: string
  unit?: string
  helperText?: string
  helperId?: string
  errorText?: string
  className?: string
  children: ReactNode
}

export function FormField({
  label,
  htmlFor,
  unit,
  helperText,
  helperId,
  errorText,
  className = '',
  children,
}: FormFieldProps) {
  return (
    <div className={['grid min-w-0 content-start gap-1.5', className].filter(Boolean).join(' ')}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-sm font-semibold text-[var(--color-primary-900)]">
          {label}
        </label>
        {unit && (
          <span className="type-caption rounded-[var(--radius-pill)] bg-[var(--color-surface-muted)] px-2 py-0.5 text-[var(--color-ink-muted)]">
            {unit}
          </span>
        )}
      </div>
      {children}
      {errorText ? (
        <p role="alert" className="text-xs font-medium text-[var(--color-error-700)]">
          {errorText}
        </p>
      ) : (
        helperText && (
          <p id={helperId} className="type-caption text-[var(--color-ink-muted)]">
            {helperText}
          </p>
        )
      )}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = '', ...props }, ref) {
    return (
      <input
        ref={ref}
        className={[CONTROL_BASE_CLASSES, className].filter(Boolean).join(' ')}
        {...props}
      />
    )
  },
)

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className = '', children, ...props }, ref) {
    return (
      <select
        ref={ref}
        className={[CONTROL_BASE_CLASSES, className].filter(Boolean).join(' ')}
        {...props}
      >
        {children}
      </select>
    )
  },
)

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string
  helperText?: string
}

export function Checkbox({ label, helperText, className = '', ...props }: CheckboxProps) {
  return (
    <label
      className={[
        'flex cursor-pointer items-start gap-2.5 text-sm text-[var(--color-ink-primary)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--color-border-default)] accent-[var(--color-primary-900)]"
        {...props}
      />
      <span className="grid gap-0.5">
        <span className="font-medium">{label}</span>
        {helperText && (
          <span className="type-caption text-[var(--color-ink-muted)]">{helperText}</span>
        )}
      </span>
    </label>
  )
}
