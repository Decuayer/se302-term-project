import { useState } from 'react'
import { FileStatusCard } from '../components/FileStatusCard'
import { useLanguage } from '../components/LanguageProvider'
import { Alert } from '../components/ui'
import { importCategories } from '../content/messages'
import { useDemo } from './DemoProvider'
import { demoMessages } from './messages'
import { demoIsReady, demoPeriodLimits, demoScenarios, type DemoScenario } from './model'

const selectClass = 'min-h-11 rounded-md border border-slate-500 bg-white px-3 py-2'

export function DemoImportPage() {
  const { demo, dispatch } = useDemo()
  const { language, numbers, text } = useLanguage()
  const copy = demoMessages[language]
  const [scenario, setScenario] = useState<DemoScenario>('empty')
  if (!demo) return null

  const scheduling = demo.progress.phase === 'searching'
  const ready = demoIsReady(demo)
  const hasSelectedFiles = Object.values(demo.importStatus).some(
    (file) => file.status === 'selected',
  )
  const blockedCourse = demo.lastResult?.conflictReport?.blockedCourseIds[0]

  return (
    <div className="grid gap-4">
      <section className="exam-panel exam-glass">
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1">
            <label htmlFor="demo-scenario" className="font-medium">
              {copy.scenario}
            </label>
            <select
              id="demo-scenario"
              className={selectClass}
              value={scenario}
              onChange={(event) => {
                const value = demoScenarios.find((key) => key === event.currentTarget.value)
                if (value) setScenario(value)
              }}
            >
              {demoScenarios.map((key) => (
                <option key={key} value={key}>
                  {copy.scenarios[key]}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="exam-secondary-action"
            onClick={() => dispatch({ type: 'load', scenario })}
          >
            {copy.load}
          </button>
        </div>
        <p className="exam-muted" id="demo-file-availability">
          {copy.sampleFiles}
        </p>
      </section>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-tour="import-cards">
        {importCategories.map((category) => {
          const file = demo.importStatus[category]
          return (
            <FileStatusCard
              key={category}
              category={category}
              state={
                file.status === 'rejected'
                  ? {
                      ...file,
                      issues: file.issues.map((issue) => ({
                        ...issue,
                        message: copy.validationError,
                      })),
                    }
                  : file
              }
              availabilityId="demo-file-availability"
              demoActions={{
                busy: demo.importing || scheduling,
                statusLabel:
                  demo.importing && file.status === 'selected' ? copy.importing : undefined,
                choose: () => dispatch({ type: 'select', category }),
                remove: () => dispatch({ type: 'remove', category }),
              }}
            />
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {demo.importing ? (
          <button
            type="button"
            className="exam-primary-action"
            onClick={() => dispatch({ type: 'finishImport' })}
          >
            {copy.finishImport}
          </button>
        ) : (
          <button
            type="button"
            className="exam-secondary-action"
            disabled={!hasSelectedFiles || scheduling}
            onClick={() => dispatch({ type: 'beginImport' })}
          >
            {copy.validate}
          </button>
        )}
        {ready && (
          <p className="exam-muted" role="status">
            {copy.ready}
          </p>
        )}
      </div>
      <section className="exam-panel exam-glass" data-tour="generate-schedule">
        <h2>{text.schedulingSetup}</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1">
            <label htmlFor="demo-days">{copy.days}</label>
            <select
              id="demo-days"
              className={selectClass}
              value={demo.daysCount}
              disabled={scheduling}
              onChange={(event) =>
                dispatch({
                  type: 'period',
                  daysCount: Number(event.currentTarget.value),
                  slotsPerDay: demo.slotsPerDay,
                })
              }
            >
              {Array.from({ length: demoPeriodLimits.maxDaysCount }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {numbers.format(index + 1)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1">
            <label htmlFor="demo-slots">{copy.slots}</label>
            <select
              id="demo-slots"
              className={selectClass}
              value={demo.slotsPerDay}
              disabled={scheduling}
              onChange={(event) =>
                dispatch({
                  type: 'period',
                  daysCount: demo.daysCount,
                  slotsPerDay: Number(event.currentTarget.value),
                })
              }
            >
              {Array.from({ length: demoPeriodLimits.maxSlotsPerDay }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {numbers.format(index + 1)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="exam-primary-action"
            disabled={!ready || scheduling}
            onClick={() => dispatch({ type: 'startSchedule' })}
          >
            {copy.generate}
          </button>
        </div>
        {scheduling && (
          <>
            <p className="exam-muted">{copy.scheduling}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="exam-secondary-action"
                onClick={() => dispatch({ type: 'finishSchedule', success: true })}
              >
                {copy.sampleResult}
              </button>
              <button
                type="button"
                className="exam-secondary-action"
                onClick={() => dispatch({ type: 'finishSchedule', success: false })}
              >
                {copy.simulateFailure}
              </button>
              <button
                type="button"
                className="exam-secondary-action"
                onClick={() => dispatch({ type: 'cancelSchedule' })}
              >
                {copy.cancel}
              </button>
            </div>
          </>
        )}
        {demo.progress.phase === 'completed' && (
          <p className="exam-status" data-status="accepted" role="status">
            {copy.scenarios.generated}
          </p>
        )}
        {demo.progress.phase === 'failed' && (
          <Alert
            variant="error"
            title={copy.scenarios.failed}
            message={copy.failure}
            className="shadow-none"
          >
            {blockedCourse && (
              <p className="text-xs font-semibold text-[var(--color-error-700)]">
                {copy.blocked} · {blockedCourse}
              </p>
            )}
          </Alert>
        )}
        {demo.progress.phase === 'cancelled' && <p role="status">{text.phase.cancelled}</p>}
      </section>
    </div>
  )
}
