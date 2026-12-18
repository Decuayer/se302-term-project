/**
 * @file SchedulerProgress.tsx
 * @module renderer/components
 *
 * Responsibility: Live progress banner shown while the scheduler runs, with the current
 * phase (searching, relaxing, optimizing), a Cancel button, and conflict report link.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-5
 * References: SRS FR-09, NFR-02, Sec. 7 (interface remains usable during scheduling)
 */
import Link from 'next/link'
import { localizeBackendMessage, stripInternalCodes } from '../lib/localizeError'
import { useAppStore } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'
import { Alert, type AlertVariant } from './ui/Alert'
import { Button } from './ui/Button'

export function SchedulerProgress() {
  const progress = useAppStore((state) => state.progress)
  const running = useAppStore((state) => state.running)
  const cancel = useAppStore((state) => state.cancelScheduler)
  const dismiss = useAppStore((state) => state.dismissProgress)
  const hasConflicts = useAppStore((state) => !!state.lastResult?.conflictReport)
  const { language, text } = useLanguage()

  if (progress.phase === 'idle') {
    return null
  }

  const label = progress.phase === 'failed' ? text.noValidSchedule : text.phase[progress.phase]
  const rawMessage = progress.message.trim()
  const localizedMessage = rawMessage
    ? stripInternalCodes(localizeBackendMessage(rawMessage, language))
    : ''
  const technicalDetails =
    progress.phase === 'failed' && rawMessage && localizedMessage !== rawMessage
      ? rawMessage
      : undefined

  const variant: AlertVariant =
    progress.phase === 'completed'
      ? 'success'
      : progress.phase === 'failed'
        ? 'error'
        : progress.phase === 'cancelled'
          ? 'warning'
          : 'info'

  return (
    <Alert
      variant={variant}
      role="status"
      title={`${text.scheduling} · ${label}`}
      message={localizedMessage || undefined}
      technicalDetails={technicalDetails}
      technicalDetailsLabel={text.common.technicalDetails}
      onDismiss={!running ? dismiss : undefined}
      dismissLabel={text.close}
      className="print:hidden"
      action={
        running ? (
          <Button variant="secondary" size="sm" onClick={() => void cancel()}>
            {text.cancel}
          </Button>
        ) : undefined
      }
    >
      {running && (
        <div className="mt-2">
          <progress
            aria-label={text.scheduling}
            max={100}
            value={progress.percent ?? undefined}
            className="block h-2 w-full overflow-hidden rounded-full accent-[var(--color-primary-900)]"
          />
        </div>
      )}
      {hasConflicts && (
        <div className="mt-1">
          <Link href="/dashboard#schedule-conflicts" className="exam-text-link text-xs">
            {text.conflictDetails} →
          </Link>
        </div>
      )}
    </Alert>
  )
}
