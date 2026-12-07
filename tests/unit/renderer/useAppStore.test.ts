/// <reference lib="dom" />

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SchedulerProgress, SchedulerRunResponse } from '../../../src/shared/ipcTypes'
import { useAppStore } from '../../../src/renderer/store/useAppStore'
import type {} from '../../../src/renderer/types/window'

afterEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  vi.unstubAllGlobals()
})

describe('renderer scheduler IPC', () => {
  it('publishes the schedule DTO and releases the progress subscription when a run ends', async () => {
    const schedule = { daysCount: 3, slotsPerDay: 2, assignments: [] }
    const data: SchedulerRunResponse = {
      success: true,
      schedule,
      relaxationsApplied: [],
      conflictReport: null,
      stats: null,
      errorMessage: null,
    }
    const unsubscribe = vi.fn()
    let update: ((progress: SchedulerProgress) => void) | undefined
    const runScheduler = vi.fn(async () => {
      update?.({ phase: 'searching', percent: 50, message: 'Searching' })
      expect(useAppStore.getState().progress.percent).toBe(50)
      update?.({ phase: 'completed', percent: 100, message: 'Schedule generated.' })
      return { ok: true, data }
    })
    vi.stubGlobal('window', {
      setTimeout: vi.fn(),
      api: {
        onSchedulerProgress: (callback: (progress: SchedulerProgress) => void) => {
          update = callback
          return unsubscribe
        },
        runScheduler,
      },
    })

    useAppStore.getState().setPeriod(3, 2)
    await useAppStore.getState().runScheduler()

    expect(runScheduler).toHaveBeenCalledWith({ daysCount: 3, slotsPerDay: 2 })
    expect(useAppStore.getState()).toMatchObject({ schedule, lastResult: data, running: false })
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('displays structured IPC errors and allows another attempt', async () => {
    const error = { code: 'NOT_IMPLEMENTED', message: 'Scheduling is unavailable.' }
    vi.stubGlobal('window', {
      api: {
        onSchedulerProgress: () => vi.fn(),
        runScheduler: async () => ({ ok: false, error }),
      },
    })

    await useAppStore.getState().runScheduler()

    expect(useAppStore.getState()).toMatchObject({
      progress: { phase: 'failed', message: error.message },
      running: false,
      schedule: null,
      toasts: [{ kind: 'error', text: error.message }],
    })
  })
})
