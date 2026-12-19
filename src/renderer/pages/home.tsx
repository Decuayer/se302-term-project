/**
 * @file home.tsx
 * @module renderer/pages
 *
 * Responsibility: Exam Scheduler welcome screen and guided import setup.
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 */
import Head from 'next/head'
import { useEffect, useRef } from 'react'
import { useLanguage } from '../components/LanguageProvider'
import { useSetupSession } from '../components/Onboarding/SetupSession'
import { SetupWizard } from '../components/Onboarding/SetupWizard'
import { Button, LinkButton } from '../components/ui'
import { importCategories } from '../content/messages'
import { useAppStore } from '../store/useAppStore'

export default function HomePage() {
  const { text } = useLanguage()
  const { step, setStep } = useSetupSession()
  const importStatus = useAppStore((state) => state.importStatus)
  const firstIncomplete = importCategories.findIndex(
    (id) => importStatus?.[id].status !== 'accepted',
  )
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
            <p className="type-caption tracking-wide uppercase">{text.university}</p>
            <h1 id="exam-welcome-title" tabIndex={-1}>
              Exam <span>Scheduler</span>
            </h1>
            <p className="exam-welcome-description type-body">{text.welcome}</p>
            <div className="exam-welcome-actions">
              {firstIncomplete === -1 ? (
                <LinkButton
                  href="/daily"
                  variant="primary"
                  size="md"
                  className="min-h-11 px-5 text-base"
                >
                  {text.dailySchedule} →
                </LinkButton>
              ) : (
                <Button
                  ref={beginButton}
                  variant="primary"
                  size="md"
                  onClick={() => setStep(firstIncomplete)}
                  className="min-h-11 px-5 text-base"
                >
                  {text.begin} <span aria-hidden="true">→</span>
                </Button>
              )}
              <LinkButton href="/dashboard" variant="secondary" size="md" className="min-h-11">
                {text.openDashboard}
              </LinkButton>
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
                  <span>{text[category]}</span>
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
