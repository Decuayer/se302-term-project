/// <reference lib="dom" />

import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  IpcResult,
  SchedulerProgress,
  SchedulerRunResponse,
} from '../../../src/shared/ipcTypes'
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

/** Stubs window.api with a scheduler that returns `result`; records the unsubscribe calls. */
function stubScheduler(run: () => Promise<IpcResult<SchedulerRunResponse>>) {
  const unsubscribe = vi.fn()
  const cancelScheduler = vi.fn(async (): Promise<IpcResult<null>> => ({ ok: true, data: null }))
  vi.stubGlobal('window', {
    setTimeout: vi.fn(),
    api: { onSchedulerProgress: () => unsubscribe, runScheduler: vi.fn(run), cancelScheduler },
  })
  return { unsubscribe, cancelScheduler }
}

const generated = (overrides: Partial<SchedulerRunResponse> = {}): SchedulerRunResponse => ({
  success: true,
  schedule: { daysCount: 5, slotsPerDay: 5, assignments: [] },
  relaxationsApplied: [],
  conflictReport: null,
  stats: null,
  errorMessage: null,
  ...overrides,
})

describe('renderer scheduler outcomes [D5-5]', () => {
  it('notifies a plain success with a localizable notice', async () => {
    stubScheduler(async () => ({ ok: true, data: generated() }))

    await useAppStore.getState().runScheduler()

    expect(useAppStore.getState().toasts).toEqual([
      expect.objectContaining({ kind: 'success', notice: { key: 'scheduleGenerated' } }),
    ])
  })

  it('warns when the exam period was relaxed and names the period used', async () => {
    stubScheduler(async () => ({
      ok: true,
      data: generated({
        relaxationsApplied: [
          { kind: 'addSlotPerDay', daysCount: 5, slotsPerDay: 5 },
          { kind: 'addDay', daysCount: 6, slotsPerDay: 5 },
        ],
      }),
    }))

    await useAppStore.getState().runScheduler()

    expect(useAppStore.getState().toasts).toEqual([
      expect.objectContaining({
        kind: 'warning',
        notice: { key: 'periodAdjusted', daysCount: 6, slotsPerDay: 5 },
      }),
    ])
  })

  it('reports "no valid schedule" even when the engine gives no message', async () => {
    const { unsubscribe } = stubScheduler(async () => ({
      ok: true,
      data: generated({ success: false, schedule: null }),
    }))

    await useAppStore.getState().runScheduler()

    expect(useAppStore.getState()).toMatchObject({
      schedule: null,
      running: false,
      progress: { phase: 'failed' },
      toasts: [{ kind: 'error', text: 'No valid schedule could be generated.' }],
    })
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('shows a cancelled run as cancelled, not failed, and unsubscribes', async () => {
    const error = { code: 'CANCELLED', message: 'Scheduling was cancelled.' } as const
    const { unsubscribe } = stubScheduler(async () => ({ ok: false, error }))

    await useAppStore.getState().runScheduler()

    expect(useAppStore.getState()).toMatchObject({
      running: false,
      progress: { phase: 'cancelled', message: error.message },
      toasts: [{ kind: 'info', text: error.message }],
    })
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('unsubscribes and recovers when the IPC call itself throws', async () => {
    const { unsubscribe } = stubScheduler(async () => {
      throw new Error('IPC channel closed')
    })

    await useAppStore.getState().runScheduler()

    expect(useAppStore.getState()).toMatchObject({
      running: false,
      progress: { phase: 'failed', message: 'IPC channel closed' },
    })
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('wires Cancel to window.api.cancelScheduler and reports a failed cancel', async () => {
    const { cancelScheduler } = stubScheduler(async () => ({ ok: true, data: generated() }))

    await useAppStore.getState().cancelScheduler()
    expect(cancelScheduler).toHaveBeenCalledOnce()
    expect(useAppStore.getState().toasts).toEqual([])

    cancelScheduler.mockResolvedValueOnce({
      ok: false,
      error: { code: 'INTERNAL_ERROR', message: 'Cancel failed.' },
    })
    await useAppStore.getState().cancelScheduler()
    expect(useAppStore.getState().toasts).toEqual([
      expect.objectContaining({ kind: 'error', text: 'Cancel failed.' }),
    ])
  })
})
