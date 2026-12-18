import { useLanguage } from '../components/LanguageProvider'
import { Alert, Button, Card } from '../components/ui'
import { useDemo } from './DemoProvider'
import { demoMessages } from './messages'

export function DemoModeControl() {
  const { available, demo, loading, entryBlocked, loadFailed, enterDemo, exitDemo } = useDemo()
  const { language } = useLanguage()
  const copy = demoMessages[language]

  if (!available) return null

  return (
    <Card aria-label={copy.mode} className="print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-1"
          role="group"
          aria-label={copy.mode}
        >
          <button
            type="button"
            className={[
              'min-h-9 rounded-[6px] px-3.5 py-1.5 text-sm font-semibold transition-colors',
              demo === null
                ? 'bg-[var(--color-primary-900)] text-white shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-primary-900)]',
            ].join(' ')}
            aria-pressed={demo === null}
            onClick={exitDemo}
          >
            {copy.real}
          </button>
          <button
            type="button"
            className={[
              'min-h-9 rounded-[6px] px-3.5 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              demo !== null
                ? 'bg-[var(--color-primary-900)] text-white shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-primary-900)]',
            ].join(' ')}
            aria-pressed={demo !== null}
            disabled={loading || entryBlocked}
            onClick={enterDemo}
          >
            {copy.demo}
          </button>
        </div>
        {loading && (
          <p className="type-small text-[var(--color-ink-muted)]" role="status">
            {copy.loading}
          </p>
        )}
      </div>
      {loadFailed && <Alert variant="error" message={copy.loadFailed} />}
    </Card>
  )
}

export function DemoBanner() {
  const { demo, exitDemo } = useDemo()
  const { language, numbers } = useLanguage()
  const copy = demoMessages[language]
  if (!demo) return null

  return (
    <div className="sticky top-0 z-20 print:hidden">
      <Alert
        variant="warning"
        role="region"
        title={
          <span lang="en" className="font-bold tracking-wide text-[var(--color-primary-900)]">
            DEMO DATA
          </span>
        }
        message={copy.banner}
        action={
          <Button variant="secondary" size="sm" onClick={exitDemo}>
            {copy.exit}
          </Button>
        }
      >
        {demo.progress.phase === 'searching' && (
          <div className="mt-2">
            <label
              htmlFor="demo-progress"
              className="text-xs font-semibold text-[var(--color-primary-900)]"
            >
              {copy.scenarios.scheduling}
              {demo.progress.percent !== null && ` · ${numbers.format(demo.progress.percent)}%`}
            </label>
            <progress
              id="demo-progress"
              max={100}
              value={demo.progress.percent ?? undefined}
              className="mt-1 block h-2.5 w-full accent-[var(--color-primary-900)]"
            />
          </div>
        )}
      </Alert>
    </div>
  )
}
