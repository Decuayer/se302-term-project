/**
 * @file Tabs.tsx
 * @module renderer/components/ui
 *
 * Responsibility: In-page navigation tabs / segmented control. Styled clearly as navigation
 * (distinct from action buttons) with full WAI-ARIA tablist keyboard navigation.
 */
import { useRef, type ReactNode } from 'react'

export interface TabItem<Value extends string> {
  value: Value
  label: string
  badge?: ReactNode
}

export interface TabsProps<Value extends string> {
  items: readonly TabItem<Value>[]
  value: Value
  onChange: (value: Value) => void
  ariaLabel: string
  variant?: 'segmented' | 'underline'
  className?: string
}

export function Tabs<Value extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  variant = 'segmented',
  className = '',
}: TabsProps<Value>) {
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])

  const handleKeyDown = (index: number, key: string) => {
    let next: number
    if (key === 'ArrowRight') next = (index + 1) % items.length
    else if (key === 'ArrowLeft') next = (index - 1 + items.length) % items.length
    else if (key === 'Home') next = 0
    else if (key === 'End') next = items.length - 1
    else return

    onChange(items[next].value)
    buttonRefs.current[next]?.focus()
  }

  if (variant === 'underline') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={['flex flex-wrap gap-1 border-b border-[var(--color-border-subtle)]', className]
          .filter(Boolean)
          .join(' ')}
      >
        {items.map((item, index) => {
          const selected = item.value === value
          return (
            <button
              key={item.value}
              ref={(el) => {
                buttonRefs.current[index] = el
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.value)}
              onKeyDown={(e) => {
                if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
                  e.preventDefault()
                  handleKeyDown(index, e.key)
                }
              }}
              className={[
                'relative -mb-px inline-flex min-h-10 items-center gap-2 border-b-2 px-4 py-2 text-sm font-semibold transition-colors',
                selected
                  ? 'border-[var(--color-accent-500)] text-[var(--color-primary-900)]'
                  : 'border-transparent text-[var(--color-ink-muted)] hover:border-[var(--color-border-default)] hover:text-[var(--color-primary-900)]',
              ].join(' ')}
            >
              <span>{item.label}</span>
              {item.badge}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={[
        'inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-1',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {items.map((item, index) => {
        const selected = item.value === value
        return (
          <button
            key={item.value}
            ref={(el) => {
              buttonRefs.current[index] = el
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => {
              if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
                e.preventDefault()
                handleKeyDown(index, e.key)
              }
            }}
            className={[
              'inline-flex min-h-9 items-center gap-2 rounded-[6px] px-3.5 py-1.5 text-sm font-semibold transition-colors',
              selected
                ? 'bg-[var(--color-surface-card)] text-[var(--color-primary-900)] shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-primary-900)]',
            ].join(' ')}
          >
            <span>{item.label}</span>
            {item.badge}
          </button>
        )
      })}
    </div>
  )
}
