/**
 * D-02 slot labels in every result view (D6-2, #52): a slot that no exam uses shows its label,
 * relaxed periods show the extra-slot labels, and the four views agree on the label of a slot.
 */
import { resolve } from 'node:path'
import { createElement, type ComponentType, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DataStore } from '../../../src/core/store/DataStore'
import { toSchedulerRunResponse } from '../../../src/main/ipc/scheduleMapping'
import { handleRunRequest } from '../../../src/main/workers/schedulerWorker'
import { indexDailySchedule } from '../../../src/renderer/lib/dailySchedule'
import { slotLabel } from '../../../src/renderer/lib/slotLabels'
import { useAppStore } from '../../../src/renderer/store/useAppStore'
import type {
  ScheduleDto,
  SchedulerRunResponse,
  WorkerResponse,
  WorkerRunPayload,
} from '../../../src/shared/ipcTypes'
import { SAMPLE_FILES } from '../../helpers/sampleData'

const D02 = ['09:00–11:00', '11:30–13:30', '14:00–16:00', '16:30–18:30']

function emptySchedule(daysCount: number, slotsPerDay: number): ScheduleDto {
  return { daysCount, slotsPerDay, assignments: [] }
}

describe('slotLabel (D-02, #52)', () => {
  it('uses the label the schedule carries', () => {
    expect(slotLabel(1, ' 13:00 ', 'en')).toBe('13:00')
  })

  it('falls back to the D-02 label for a slot without a carried label', () => {
    expect(D02.map((_, slot) => slotLabel(slot, null, 'en'))).toEqual(D02)
    expect(D02.map((_, slot) => slotLabel(slot, '', 'tr'))).toEqual(D02)
  })

  it('labels the slots added by relaxation, in English and Turkish', () => {
    expect([slotLabel(4, null, 'en'), slotLabel(5, 'Extra slot 6', 'en')]).toEqual([
      'Extra slot 5',
      'Extra slot 6',
    ])
    expect([slotLabel(4, null, 'tr'), slotLabel(5, 'Extra slot 6', 'tr')]).toEqual([
      'Ek oturum 5',
      'Ek oturum 6',
    ])
  })

  it('uses configured custom slot labels when a slot carries no label', () => {
    expect(slotLabel(1, null, 'tr', ['08:30–10:30', '11:00–13:00'])).toBe('11:00–13:00')
  })
})

describe('indexDailySchedule rows for empty slots (D-02, #52)', () => {
  it('labels every slot of the default 5 × 4 period, even without exams', () => {
    expect(indexDailySchedule(emptySchedule(5, 4)).rows.map((row) => row.timeLabel)).toEqual(D02)
  })

  it('labels the extra slots of a relaxed 10 × 6 period', () => {
    expect(indexDailySchedule(emptySchedule(10, 6)).rows.map((row) => row.timeLabel)).toEqual([
      ...D02,
      'Extra slot 5',
      'Extra slot 6',
    ])
  })
})

/** The four sample files → DataStore → worker → main-process response, as in the app. */
function runSample(): SchedulerRunResponse {
  const store = new DataStore()
  for (const [category, file] of Object.entries(SAMPLE_FILES)) {
    store.importFile(category as keyof typeof SAMPLE_FILES, file)
  }
  const payload: WorkerRunPayload = store.toWorkerPayload(5, 4)
  const messages: WorkerResponse[] = []
  handleRunRequest(payload, (message) => messages.push(message))
  const last = messages.at(-1)
  if (last?.type !== 'result') throw new Error(`The run did not finish: ${JSON.stringify(last)}`)
  return toSchedulerRunResponse(last.payload, payload)
}

// The root tsconfig has no JSX setting, so the .tsx modules are loaded by path at run time.
const RENDERER = resolve(__dirname, '../../../src/renderer')
const pages: [string, ComponentType][] = []
let DemoProvider: ComponentType<{ children: ReactNode }>

// A static render reads the store's initial state (the server snapshot of zustand), so the
// result goes into that object and is restored afterwards.
const initialState = useAppStore.getInitialState()
const { lastResult: initialResult, schedule: initialSchedule } = initialState
afterAll(() => {
  Object.assign(initialState, { lastResult: initialResult, schedule: initialSchedule })
})

beforeAll(async () => {
  ;({ DemoProvider } = (await import(resolve(RENDERER, 'demo/DemoProvider.tsx'))) as {
    DemoProvider: typeof DemoProvider
  })
  for (const [name, file] of [
    ['Daily Slots', 'pages/daily.tsx'],
    ['Classrooms', 'pages/classrooms.tsx'],
    ['Courses', 'pages/courses.tsx'],
    ['Students', 'pages/students.tsx'],
  ]) {
    pages.push([
      name,
      ((await import(resolve(RENDERER, file))) as { default: ComponentType }).default,
    ])
  }
})

describe('slot labels in the result views on the 7 × 6 sample result (D6-2, #52)', () => {
  const result = runSample()

  it('is the 7 × 6 period, where slots 2, 4 and 6 hold no exam', () => {
    expect(result.success).toBe(true)
    expect([result.schedule!.daysCount, result.schedule!.slotsPerDay]).toEqual([7, 6])
    const used = new Set(result.schedule!.assignments.map((exam) => exam.timeSlot.slotIndex))
    expect([...used].sort()).toEqual([0, 2, 4])
  })

  it('shows every slot with its D-02 label, and the same label in every view (TR)', () => {
    Object.assign(initialState, { lastResult: result, schedule: result.schedule })
    for (const [name, Page] of pages) {
      const html = renderToStaticMarkup(
        createElement(DemoProvider, { children: createElement(Page) }),
      )
      if (name === 'Students') {
        expect(html).toContain('id="student-search"')
        expect(html).not.toContain('09:00')
        continue
      }
      // used slots: the course view lists only these
      for (const label of ['09:00–11:00', '14:00–16:00', 'Ek oturum 5']) {
        expect(html, `${name}: ${label}`).toContain(label)
      }
      if (name !== 'Courses') {
        // slots that no exam uses, in the slot matrices and the student calendar
        for (const label of ['11:30–13:30', '16:30–18:30', 'Ek oturum 6']) {
          expect(html, `${name}: ${label}`).toContain(label)
        }
      }
      // no generic slot number and no untranslated extra-slot label is left
      expect(html, name).not.toMatch(/\d\. oturum|Extra slot/)
    }
  })
})
