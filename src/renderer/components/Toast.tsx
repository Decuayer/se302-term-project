/**
 * @file Toast.tsx
 * @module renderer/components
 *
 * Responsibility: Stack of transient notifications (success, error, warning, info)
 * for import results, scheduling outcome and export results.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-5
 * References: SRS FR-06, FR-09, SR-08, NFR-03
 */
import { useAppStore, type ToastMessage } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'

const colors = {
  success: 'border-green-600',
  error: 'border-red-600',
  warning: 'border-amber-600',
  info: 'border-blue-600',
}

export function ToastContainer() {
  const toasts = useAppStore((state) => state.toasts)
  const dismiss = useAppStore((state) => state.dismissToast)
  const { text, numbers } = useLanguage()
  const describe = ({ text: plain, notice }: ToastMessage) => {
    if (!notice) return plain
    if (notice.key === 'scheduleGenerated') return text.toasts.scheduleGenerated
    return text.toasts.periodAdjusted(
      numbers.format(notice.daysCount),
      numbers.format(notice.slotsPerDay),
    )
  }

  return (
    <div
      className="pointer-events-none fixed right-4 bottom-4 z-20 flex max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-3 rounded border-s-4 bg-white p-3 text-sm shadow ${colors[toast.kind]}`}
        >
          <p>{describe(toast)}</p>
          <button
            type="button"
            className="ms-auto px-2"
            onClick={() => dismiss(toast.id)}
            aria-label={text.close}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
