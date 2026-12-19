import router from 'next/router'
import { useAppStore } from '../../store/useAppStore'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { importCategories } from '../../content/messages'
import { useImportStatus } from '../../store/useImportStatus'
import { FileStatusCard } from '../FileStatusCard'
import { useLanguage } from '../LanguageProvider'

interface SetupWizardProps {
  requestedStep: number
  onStepChange: (step: number) => void
  onBackToWelcome: () => void
  onFinish: () => void
}

export function SetupWizard({
  requestedStep,
  onStepChange,
  onBackToWelcome,
  onFinish,
}: SetupWizardProps) {
  const { text } = useLanguage()
  const importing = useAppStore((state) => state.importing)
  const { status, failure } = useImportStatus()
  const heading = useRef<HTMLHeadingElement>(null)
  const firstIncomplete = importCategories.findIndex(
    (category) => status?.[category].status !== 'accepted',
  )
  const ready = firstIncomplete === -1
  const lastAvailableStep = ready ? importCategories.length - 1 : firstIncomplete
  useEffect(() => {
    if (ready && !importing)
      void router.replace('/daily').then((changed) => {
        if (changed) onFinish()
      })
  }, [ready, importing, onFinish])
  const step = Math.min(requestedStep, lastAvailableStep)
  const category = importCategories[step]

  useEffect(() => {
    heading.current?.focus()
  }, [step])

  return (
    <section className="exam-setup exam-glass" aria-label={text.setup}>
      <ol className="exam-stepper">
        {importCategories.map((id, index) => {
          const complete = status?.[id].status === 'accepted'
          return (
            <li key={id} aria-current={step === index ? 'step' : undefined}>
              <button
                type="button"
                disabled={index > lastAvailableStep}
                onClick={() => onStepChange(index)}
              >
                <span className="exam-step-number" data-complete={complete} aria-hidden="true">
                  {complete ? '✓' : index + 1}
                </span>
                <span>{text[id]}</span>
              </button>
            </li>
          )
        })}
      </ol>
      <div className="exam-setup-body">
        <div className="exam-panel-heading">
          <p className="exam-muted">{text.setup}</p>
          <Link href="/dashboard" className="exam-text-link">
            {text.openDashboard}
          </Link>
        </div>
        <h1 ref={heading} tabIndex={-1}>
          {text[category]}
        </h1>

        <p className="exam-setup-description">{text.stepDescriptions[category]}</p>
        <FileStatusCard
          key={category}
          category={category}
          state={status?.[category]}
          availabilityId="setup-file-availability"
          showHeading={false}
        />
        <p id="setup-file-availability" className="exam-muted">
          {text.pickerHint}
        </p>
        {failure && status === null && (
          <p className="exam-muted" role="status">
            {text.importStatusFailure[failure]}
          </p>
        )}
        <div className="exam-setup-actions">
          <button
            type="button"
            className="exam-secondary-action"
            onClick={step === 0 ? onBackToWelcome : () => onStepChange(step - 1)}
          >
            {text.back}
          </button>
          {!ready ? (
            <button
              type="button"
              className="exam-primary-action"
              disabled={importing || status?.[category].status !== 'accepted'}
              onClick={() => onStepChange(step + 1)}
            >
              {text.continue} <span aria-hidden="true">→</span>
            </button>
          ) : (
            <Link href="/daily" className="exam-primary-action" onNavigate={onFinish}>
              {text.finish} <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
