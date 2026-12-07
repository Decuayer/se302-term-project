import { useLanguage } from '../components/LanguageProvider'
import { useDemo } from './DemoProvider'
import { demoMessages } from './messages'

export function DemoModeControl() {
  const { available, demo, loading, entryBlocked, loadFailed, enterDemo, exitDemo } = useDemo()
  const { language } = useLanguage()
  const copy = demoMessages[language]

  if (!available) return null

  return (
    <section className="exam-panel exam-glass mb-4" aria-label={copy.mode}>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={copy.mode}>
        <button
          type="button"
          className="exam-secondary-action aria-pressed:border-[var(--exam-navy)] aria-pressed:bg-brand-50"
          aria-pressed={demo === null}
          onClick={exitDemo}
        >
          {copy.real}
        </button>
        <button
          type="button"
          className="exam-secondary-action aria-pressed:border-[var(--exam-navy)] aria-pressed:bg-brand-50"
          aria-pressed={demo !== null}
          disabled={loading || entryBlocked}
          onClick={enterDemo}
        >
          {copy.demo}
        </button>
      </div>
      {loading && (
        <p className="exam-muted" role="status">
          {copy.loading}
        </p>
      )}
      {loadFailed && <p role="alert">{copy.loadFailed}</p>}
    </section>
  )
}

export function DemoBanner() {
  const { demo, exitDemo } = useDemo()
  const { language, numbers } = useLanguage()
  const copy = demoMessages[language]
  if (!demo) return null

  return (
    <div className="sticky top-0 z-20 mb-4 rounded-lg border border-orange-300 bg-[#fff2e6] px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-bold text-[var(--exam-navy)]" lang="en">
            DEMO DATA
          </p>
          <p className="text-sm text-slate-700">{copy.banner}</p>
        </div>
        <button type="button" className="exam-secondary-action" onClick={exitDemo}>
          {copy.exit}
        </button>
      </div>
      {demo.progress.phase === 'searching' && (
        <div className="mt-3">
          <label htmlFor="demo-progress" className="text-sm font-medium">
            {copy.scenarios.scheduling}
            {demo.progress.percent !== null && ` · ${numbers.format(demo.progress.percent)}%`}
          </label>
          <progress
            id="demo-progress"
            max={100}
            value={demo.progress.percent ?? undefined}
            className="block h-3 w-full accent-[var(--exam-navy)]"
          />
        </div>
      )}
    </div>
  )
}
