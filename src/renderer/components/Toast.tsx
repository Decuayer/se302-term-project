/**
 * @file Toast.tsx
 * @module renderer/components
 *
 * Responsibility: Stack of transient notifications (success, error, warning, info)
 * in one bottom-right position with semantic icons and styles. Non-error toasts
 * auto-dismiss after 4–5 s; error toasts stay until explicitly dismissed.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-5
 * References: SRS FR-06, FR-09, SR-08, NFR-03
 */
import Link from 'next/link'
import { localizeBackendMessage, localizeIpcErrorStructured } from '../lib/localizeError'
import { useAppStore, type ToastMessage } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'

const STYLES: Record<ToastMessage['kind'], { container: string; icon: string }> = {
  success: {
    container:
      'border-[var(--color-success-200)] border-s-[var(--color-success-700)] bg-[var(--color-surface-card)]',
    icon: 'text-[var(--color-success-700)]',
  },
  error: {
    container:
      'border-[var(--color-error-200)] border-s-[var(--color-error-700)] bg-[var(--color-surface-card)]',
    icon: 'text-[var(--color-error-700)]',
  },
  warning: {
    container:
      'border-[var(--color-accent-200)] border-s-[var(--color-accent-500)] bg-[var(--color-surface-card)]',
    icon: 'text-[var(--color-accent-700)]',
  },
  info: {
    container:
      'border-[var(--color-info-200)] border-s-[var(--color-info-700)] bg-[var(--color-surface-card)]',
    icon: 'text-[var(--color-info-700)]',
  },
}

function ToastIcon({ kind }: { kind: ToastMessage['kind'] }) {
  const cls = `mt-0.5 h-4 w-4 shrink-0 ${STYLES[kind].icon}`
  if (kind === 'success') {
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
  if (kind === 'error') {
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
  if (kind === 'warning') {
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

export function ToastContainer() {
  const toasts = useAppStore((state) => state.toasts)
  const dismiss = useAppStore((state) => state.dismissToast)
  const { language, text, numbers } = useLanguage()

  const describe = ({ text: plain, notice, errorCode }: ToastMessage) => {
    if (notice) {
      if (notice.key === 'scheduleGenerated') return text.toasts.scheduleGenerated
      return text.toasts.periodAdjusted(
        numbers.format(notice.daysCount),
        numbers.format(notice.slotsPerDay),
      )
    }
    if (errorCode) return localizeIpcErrorStructured(errorCode, plain, language).summary
    return localizeBackendMessage(plain, language)
  }

  return (
    <div
      className="pointer-events-none fixed right-5 bottom-5 z-40 flex w-full max-w-sm flex-col gap-2.5 print:hidden"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          data-kind={toast.kind}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          className={[
            'exam-toast pointer-events-auto flex items-start gap-3 rounded-[12px] border border-s-4 p-3.5 text-sm shadow-[var(--shadow-elevated)]',
            STYLES[toast.kind].container,
          ].join(' ')}
        >
          <ToastIcon kind={toast.kind} />
          <div className="min-w-0 flex-1">
            <p className="text-[var(--color-ink-primary)] wrap-break-word">{describe(toast)}</p>
            {toast.hasConflictReport && (
              <Link
                href="/dashboard#schedule-conflicts"
                className="exam-text-link mt-1.5 inline-block text-xs"
                onClick={() => dismiss(toast.id)}
              >
                {text.conflictDetails} →
              </Link>
            )}
          </div>
          <button
            type="button"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-ink-primary)]"
            onClick={() => dismiss(toast.id)}
            aria-label={text.close}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ))}
    </div>
  )
}
