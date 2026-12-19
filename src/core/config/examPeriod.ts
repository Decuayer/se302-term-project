import { SETTINGS_LIMITS } from './settings'

export interface ExamPeriod {
  start: string
  end: string
  skipWeekends: boolean
}

export interface SchedulePeriod extends ExamPeriod {
  dates: string[]
  slotLabels: string[]
}

export function isoDay(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function validDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.valueOf()) && isoDay(date) === value
}

// UTC date-only arithmetic avoids DST offsets. Bound iteration even for untrusted IPC input.
export function examDates({ start, end, skipWeekends }: ExamPeriod): string[] {
  if (!validDay(start) || !validDay(end) || start > end) return []
  const dates: string[] = []
  const cursor = new Date(start)
  const last = new Date(end)
  while (cursor <= last) {
    if (!skipWeekends || ![0, 6].includes(cursor.getUTCDay())) dates.push(isoDay(cursor))
    if (dates.length > SETTINGS_LIMITS.maxDays) return []
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return dates
}

// A saved start date and default duration are a suggested range, never an automatic run.
export function initialPeriod({
  startDate,
  skipWeekends,
  defaultDaysCount,
}: {
  startDate: string | null
  skipWeekends: boolean
  defaultDaysCount: number
}): ExamPeriod {
  const period = { start: validDay(startDate) ? startDate : '', end: '', skipWeekends }
  if (
    !period.start ||
    !Number.isInteger(defaultDaysCount) ||
    defaultDaysCount > SETTINGS_LIMITS.maxDays
  )
    return period
  const cursor = new Date(period.start)
  for (
    let remaining = defaultDaysCount;
    remaining > 0;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  ) {
    if (!skipWeekends || ![0, 6].includes(cursor.getUTCDay())) remaining--
    if (remaining === 0) period.end = isoDay(cursor)
  }
  return period
}

export function configuredTime(label: string | undefined) {
  return !!label && /\b(?:[01]?\d|2[0-3]):[0-5]\d\b/.test(label)
}

export function dateLabel(
  iso: string,
  language: 'tr' | 'en',
  style: 'full' | 'short' | 'tab' = 'short',
) {
  const locale = language === 'tr' ? 'tr-TR' : 'en-GB'
  const date = new Date(iso)
  const day = date.toLocaleDateString(locale, {
    timeZone: 'UTC',
    day: 'numeric',
    month: style === 'full' ? 'long' : 'short',
    year: style === 'tab' ? undefined : 'numeric',
  })
  if (style === 'short') return day
  const weekday = date.toLocaleDateString(locale, {
    timeZone: 'UTC',
    weekday: style === 'full' ? 'long' : 'short',
  })
  return style === 'tab' ? weekday + ' ' + day : day + ', ' + weekday
}

export function scheduleDate(
  schedule: { period?: SchedulePeriod } | null,
  index: number,
  language: 'tr' | 'en',
  style?: 'full' | 'short' | 'tab',
) {
  const iso = schedule?.period?.dates[index]
  return iso ? dateLabel(iso, language, style) : '—'
}
