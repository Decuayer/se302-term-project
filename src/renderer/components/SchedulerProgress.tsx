/**
 * @file SchedulerProgress.tsx
 * @module renderer/components
 *
 * Responsibility: Live progress bar shown while the scheduler runs, with the current
 * phase (searching, relaxing, optimizing) and a cancel button.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-5
 * References: SRS FR-09, NFR-02, Sec. 7 (interface remains usable during scheduling)
 */
import Link from 'next/link'
import { useAppStore } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'

export function SchedulerProgress() {
  const progress = useAppStore((state) => state.progress)
  const running = useAppStore((state) => state.running)
  const cancel = useAppStore((state) => state.cancelScheduler)
  const hasConflicts = useAppStore((state) => !!state.lastResult?.conflictReport)
  const { text } = useLanguage()

  if (progress.phase === 'idle') {
    return null
  }

  const label = progress.phase === 'failed' ? text.noValidSchedule : text.phase[progress.phase]
  return (
    <div className="exam-panel exam-glass mb-4 text-sm">
      <div role="status">
        <p>
          {text.scheduling} · {label}
        </p>
        {progress.message && <p>{progress.message}</p>}
      </div>
      {running && (
        <div className="flex items-center gap-3">
          <progress aria-label={text.scheduling} max={100} value={progress.percent ?? undefined} />
          <button type="button" className="exam-secondary-action" onClick={() => void cancel()}>
            {text.cancel}
          </button>
        </div>
      )}
      {hasConflicts && (
        <Link href="/dashboard#schedule-conflicts" className="exam-text-link">
          {text.conflictDetails}
        </Link>
      )}
    </div>
  )
}
