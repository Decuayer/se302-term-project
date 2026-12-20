import { EmptyState } from './EmptyState'
import { useState } from 'react'
import router from 'next/router'
import { DEFAULT_SCHEDULER_CONFIG } from '../../core/config/defaults'
import { SETTINGS_LIMITS } from '../../core/config/settings'
import {
  configuredTime,
  dateLabel,
  examDates,
  isoDay,
  initialPeriod,
  type ExamPeriod,
} from '../../core/config/examPeriod'
import { useAppStore } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'
import { Alert, Button, Card, CardHeader, LinkButton } from './ui'
import { importCategories } from '../content/messages'

export function ExamPeriodPicker() {
  const { text, language } = useLanguage()
  const copy = text.calendar

  const {
    settings,
    slotsPerDay,
    importStatus,
    running,
    importing,
    draftPeriod,
    runScheduler,
    lastResult,
    progress,
  } = useAppStore()
  const ready = importCategories.every((id) => importStatus?.[id].status === 'accepted')
  const { slotLabels } = settings.period
  const period = draftPeriod ?? initialPeriod(settings.period)
  const { start, end, skipWeekends } = period
  const update = (patch: Partial<ExamPeriod>) =>
    useAppStore.setState({ draftPeriod: { ...period, ...patch } })
  const dates = examDates(period)
  const [month, setMonth] = useState(() => {
    const now = new Date()
    const date = start ? new Date(start) : new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1))
    date.setUTCDate(1)
    return date
  })
  const at = (offset: number, day = 1) =>
    new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + offset, day))
  const offset = (month.getUTCDay() + 6) % 7
  const locale = language
  const select = (iso: string) => {
    if (!start || end) update({ start: iso, end: '' })
    else if (iso < start) update({ start: iso, end: start })
    else update({ end: iso })
  }
  const maxSlots = Math.max(
    DEFAULT_SCHEDULER_CONFIG.relaxation.maxSlotsPerDay,
    settings.relaxation.maxSlotsPerDay,
  )
  const times = Array.from({ length: slotsPerDay }, (_, i) => slotLabels[i])
  const missing = times.some((label) => !configuredTime(label))
  const required = lastResult?.requiredPeriod
  const generate = async () => {
    await runScheduler(period)
    if (useAppStore.getState().schedule && router.pathname !== '/daily') await router.push('/daily')
  }
  if (!ready)
    return <EmptyState title={text.dailyView.noSchedule} message={text.schedulingPrerequisite} />
  return (
    <Card className="print:hidden" data-tour="generate-schedule">
      <CardHeader title={text.schedulingSetup} />
      <fieldset disabled={running} className="grid min-w-0 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 p-3 text-sm text-[var(--exam-navy)]">
          <div className="mb-3 flex items-center justify-between">
            <Button
              aria-label={copy.previous}
              disabled={isoDay(month) === '1000-01-01'}
              onClick={() => setMonth(at(-1))}
            >
              ‹
            </Button>
            <strong aria-live="polite">
              {month.toLocaleDateString(locale, {
                month: 'long',
                year: 'numeric',
                timeZone: 'UTC',
              })}
            </strong>
            <Button
              aria-label={copy.next}
              disabled={isoDay(month) === '9999-12-01'}
              onClick={() => setMonth(at(1))}
            >
              ›
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className="pb-2 text-xs font-semibold text-slate-500">
                {at(0, i + 1 - offset).toLocaleDateString(locale, {
                  weekday: 'short',
                  timeZone: 'UTC',
                })}
              </span>
            ))}
            {Array.from({ length: at(1, 0).getUTCDate() }, (_, i) => {
              const day = at(0, i + 1)
              const iso = isoDay(day)
              const selected = iso === start || iso === end
              const excluded = skipWeekends && [0, 6].includes(day.getUTCDay())
              return (
                <button
                  type="button"
                  key={iso}
                  style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                  data-date={iso}
                  aria-label={dateLabel(iso, language, 'full')}
                  aria-pressed={selected || dates.includes(iso)}
                  onClick={() => select(iso)}
                  className={
                    'h-9 hover:ring-2 hover:ring-orange-300 focus-visible:z-10 ' +
                    (selected
                      ? 'rounded-lg bg-[var(--color-accent-500)] font-bold text-[var(--exam-orange-ink)]'
                      : dates.includes(iso)
                        ? 'bg-orange-100 font-semibold'
                        : excluded
                          ? 'text-slate-400'
                          : '')
                  }
                >
                  {i + 1}
                </button>
              )
            })}
          </div>
        </div>
        <div className="flex flex-col items-start justify-center gap-4 text-sm">
          <div
            className="w-full rounded-xl bg-[var(--color-primary-50)] p-4 text-[var(--exam-navy)]"
            aria-live="polite"
          >
            <div className="flex items-center justify-between gap-2">
              <strong>
                {start
                  ? dateLabel(start, language) + ' – ' + (end ? dateLabel(end, language) : copy.end)
                  : copy.start}
              </strong>
              <Button
                variant="ghost"
                disabled={!start}
                onClick={() => update({ start: '', end: '' })}
              >
                {copy.clear}
              </Button>
            </div>
            {end && (
              <p className="mt-1 font-medium">
                {dates.length ? copy.count(dates.length) : copy.invalid(SETTINGS_LIMITS.maxDays)}
              </p>
            )}
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={skipWeekends}
              onChange={(e) => update({ skipWeekends: e.target.checked })}
            />
            {copy.weekdays}
          </label>
          <div>
            <h3 className="mb-2 font-semibold">{text.slots}</h3>
            <div className="flex flex-wrap gap-2" role="group" aria-label={text.slots}>
              {Array.from({ length: maxSlots }, (_, i) => (
                <Button
                  key={i}
                  aria-pressed={slotsPerDay === i + 1}
                  variant={slotsPerDay === i + 1 ? 'primary' : 'secondary'}
                  onClick={() => useAppStore.setState({ slotsPerDay: i + 1 })}
                >
                  {i + 1}
                </Button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs tabular-nums">
              {times.map((time, i) => (
                <span className="rounded-md bg-slate-100 px-2 py-1" key={i}>
                  {configuredTime(time) ? time : '—'}
                </span>
              ))}
            </div>
          </div>
          {missing && <LinkButton href="/settings">{copy.times}</LinkButton>}
          <Button
            variant="primary"
            size="md"
            className="w-full"
            loading={running}
            disabled={missing || !dates.length || importing || running}
            onClick={() => void generate()}
          >
            {text.generate}
          </Button>
        </div>
      </fieldset>
      {progress.phase === 'failed' && required && (
        <Alert
          variant="error"
          message={copy.required(
            text.dimensions(String(required.daysCount), String(required.slotsPerDay)),
          )}
        />
      )}
    </Card>
  )
}
