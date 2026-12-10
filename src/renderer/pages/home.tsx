/**
 * @file home.tsx
 * @module renderer/pages
 *
 * Responsibility: Exam Scheduler welcome screen and guided import setup.
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 */
import Head from 'next/head'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { useLanguage } from '../components/LanguageProvider'
import { useSetupSession } from '../components/Onboarding/SetupSession'
import { SetupWizard } from '../components/Onboarding/SetupWizard'
import { importCategories } from '../content/messages'
import { useAppStore } from '../store/useAppStore'

export default function HomePage() {
  const { text } = useLanguage()
  const { step, setStep } = useSetupSession()
  const importStatus = useAppStore((state) => state.importStatus)
  const beginButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)

  useEffect(() => {
    if (step === null && returnFocus.current) {
      returnFocus.current = false
      beginButton.current?.focus()
    }
  }, [step])

  return (
    <div className="exam-home">
      <Head>
        <title>{`${step === null ? text.home : text.setup} - Exam Scheduler`}</title>
      </Head>
      {step === null ? (
        <section className="exam-welcome exam-glass" aria-labelledby="exam-welcome-title">
          <div className="exam-welcome-copy">
            <p className="exam-muted">{text.university}</p>
            <h1 id="exam-welcome-title" tabIndex={-1}>
              Exam <span>Scheduler</span>
            </h1>
            <p className="exam-welcome-description">{text.welcome}</p>
            <div className="exam-welcome-actions">
              <button
                type="button"
                ref={beginButton}
                className="exam-primary-action"
                onClick={() => setStep(0)}
              >
                {text.begin} <span aria-hidden="true">→</span>
              </button>
              <Link href="/dashboard" className="exam-text-link">
                {text.openDashboard}
              </Link>
            </div>
          </div>
          <ol className="exam-welcome-steps" aria-label={text.setup}>
            {importCategories.map((category, index) => {
              const accepted = importStatus?.[category].status === 'accepted'
              return (
                <li key={category}>
                  <span className="exam-step-number" data-complete={accepted} aria-hidden="true">
                    {accepted ? '✓' : index + 1}
                  </span>
                  {text[category]}
                  {accepted && <span className="sr-only"> · {text.status.accepted}</span>}
                </li>
              )
            })}
          </ol>
        </section>
      ) : (
        <SetupWizard
          requestedStep={step}
          onStepChange={setStep}
          onBackToWelcome={() => {
            returnFocus.current = true
            setStep(null)
          }}
          onFinish={() => setStep(null)}
        />
      )}
    </div>
  )
}
