import path from 'node:path'
import { Worker } from 'node:worker_threads'
import type { IpcMainInvokeEvent } from 'electron'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DataStore } from '../../../src/core/store/DataStore'
import type {
  IpcResult,
  SchedulerProgress,
  SchedulerRunResponse,
  WorkerRunPayload,
} from '../../../src/shared/ipcTypes'

const electron = vi.hoisted(() => ({
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))
vi.mock('electron', () => electron)

const { SchedulerWorkerManager } = await import('../../../src/main/workers/workerManager')
const { IPC_CHANNELS } = await import('../../../src/main/ipc/channels')
const { registerSchedulerHandlers } = await import('../../../src/main/ipc/schedulerHandlers')
const { resetIpcSecurity, setAllowedOrigins, trustWebContents } =
  await import('../../../src/main/ipc/security')

const FIXTURES = path.resolve(import.meta.dirname, '../../fixtures/workers')
const fixture = (name: string) => path.join(FIXTURES, name)

const payload: WorkerRunPayload = {
  studentIds: ['Std_ID_001'],
  courses: [{ courseId: 'CourseCode_01', enrolledStudentIds: ['Std_ID_001'] }],
  classrooms: [{ classroomId: 'Classroom_01', capacity: 40 }],
  daysCount: 5,
  slotsPerDay: 4,
}

/** Exposes the active worker so tests can check its listeners and termination. */
class InspectableManager extends SchedulerWorkerManager {
  get worker(): Worker | null {
    return this.activeWorker
  }
}

function startRun(name: string, timeoutMs = 10_000) {
  const manager = new InspectableManager({ workerPath: fixture(name), timeoutMs })
  const progress: SchedulerProgress[] = []
  const run = manager.run(payload, { onProgress: (update) => progress.push(update) })
  const worker = manager.worker
  if (!worker) throw new Error('expected an active worker')
  return { manager, run, worker, progress }
}

function expectNoListeners(worker: Worker): void {
  expect(worker.listenerCount('message')).toBe(0)
  expect(worker.listenerCount('messageerror')).toBe(0)
  expect(worker.listenerCount('exit')).toBeLessThanOrEqual(1) // only the late-error cleanup
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('SchedulerWorkerManager with real worker threads', () => {
  it('resolves with the result, relays progress and cleans up', async () => {
    const terminate = vi.spyOn(Worker.prototype, 'terminate')
    const { manager, run, worker, progress } = startRun('success.mjs')

    const result = await run

    expect(result.ok).toBe(true)
    expect(result.ok && result.data.success).toBe(true)
    expect(progress).toHaveLength(50)
    expect(progress.at(-1)).toMatchObject({ phase: 'searching', percent: 98 })
    expect(manager.isRunning()).toBe(false)
    expect(terminate).toHaveBeenCalledOnce()
    expectNoListeners(worker)
  })

  it('maps an engine error message to ENGINE_ERROR', async () => {
    const { run } = startRun('engineError.mjs')
    await expect(run).resolves.toEqual({
      ok: false,
      error: {
        code: 'ENGINE_ERROR',
        message: 'The scheduling engine is not available yet (task D4-2).',
      },
    })
  })

  it.each([
    ['process.exit(1)', 'crashExit.mjs'],
    ['an exception while loading', 'throwOnLoad.mjs'],
  ])('reports a worker that dies with %s as WORKER_CRASHED', async (_label, name) => {
    const { manager, run, worker } = startRun(name)

    await expect(run).resolves.toMatchObject({ ok: false, error: { code: 'WORKER_CRASHED' } })
    expect(manager.isRunning()).toBe(false)
    expectNoListeners(worker)
  })

  it('reports a malformed reply as INTERNAL_ERROR', async () => {
    const { run } = startRun('malformed.mjs')
    await expect(run).resolves.toMatchObject({ ok: false, error: { code: 'INTERNAL_ERROR' } })
  })

  it('stops a run that exceeds the timeout with TIMEOUT and terminates the worker', async () => {
    const terminate = vi.spyOn(Worker.prototype, 'terminate')
    const { manager, run, worker } = startRun('hang.mjs', 200)

    const result = await run

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'TIMEOUT',
        message: 'The scheduler did not finish within 1 second and was stopped.',
      },
    })
    expect(terminate).toHaveBeenCalledOnce()
    expect(manager.isRunning()).toBe(false)
    expectNoListeners(worker)
  })

  it('clears the timeout timer when a run finishes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { run } = startRun('engineError.mjs', 60_000)
    expect(vi.getTimerCount()).toBe(1)

    await run

    expect(vi.getTimerCount()).toBe(0)
  })

  it('cancel() terminates the worker and settles the run with CANCELLED', async () => {
    const terminate = vi.spyOn(Worker.prototype, 'terminate')
    const { manager, run, worker } = startRun('hang.mjs')

    await manager.cancel()

    await expect(run).resolves.toEqual({
      ok: false,
      error: { code: 'CANCELLED', message: 'Scheduling was cancelled.' },
    })
    expect(terminate).toHaveBeenCalledOnce()
    expect(manager.isRunning()).toBe(false)
    expectNoListeners(worker)
  })

  it('cancel() is a harmless no-op when nothing is running', async () => {
    const manager = new SchedulerWorkerManager({ workerPath: fixture('hang.mjs') })
    await expect(manager.cancel()).resolves.toBeUndefined()
    expect(manager.isRunning()).toBe(false)
  })

  it('settles exactly once even when cancel and the result race', async () => {
    const { manager, run } = startRun('success.mjs')
    await Promise.all([manager.cancel(), manager.cancel()])
    const result = await run
    // Either outcome is valid, but the promise settled once and the manager is idle again.
    expect(['CANCELLED', undefined]).toContain(result.ok ? undefined : result.error.code)
    expect(manager.isRunning()).toBe(false)
  })

  it('returns BUSY for a second run while one is active', async () => {
    const { manager, run } = startRun('hang.mjs')

    await expect(manager.run(payload)).resolves.toMatchObject({
      ok: false,
      error: { code: 'BUSY' },
    })

    await manager.cancel()
    await run
  })

  it('accepts a new run after a failed one', async () => {
    const manager = new SchedulerWorkerManager({ workerPath: fixture('crashExit.mjs') })
    await expect(manager.run(payload)).resolves.toMatchObject({ ok: false })
    await expect(manager.run(payload)).resolves.toMatchObject({
      ok: false,
      error: { code: 'WORKER_CRASHED' },
    })
    expect(manager.isRunning()).toBe(false)
  })

  it('keeps the main thread responsive while the worker is busy', async () => {
    const manager = new SchedulerWorkerManager({ workerPath: fixture('busy.mjs') })
    let ticks = 0
    const interval = setInterval(() => {
      ticks += 1
    }, 50)
    const started = Date.now()

    const result = await manager.run(payload)
    clearInterval(interval)
    const elapsed = Date.now() - started

    expect(result.ok).toBe(true)
    // The worker blocked its own thread for 1.5 s; the main thread kept ticking every 50 ms.
    expect(elapsed).toBeGreaterThanOrEqual(1400)
    expect(ticks).toBeGreaterThanOrEqual(Math.floor((elapsed / 50) * 0.7))
  })
})

describe('scheduler:run and scheduler:cancel through IPC with a real worker', () => {
  const APP_ORIGIN = 'app://-'

  function setup(workerName: string) {
    resetIpcSecurity()
    setAllowedOrigins([APP_ORIGIN])
    electron.ipcMain.handle.mockClear()
    const mainFrame = { origin: APP_ORIGIN }
    const sender = { id: 99, mainFrame, send: vi.fn(), isDestroyed: () => false, once: vi.fn() }
    trustWebContents(sender as never)
    const event = { sender, senderFrame: mainFrame } as unknown as IpcMainInvokeEvent
    const dataStore = {
      isReady: () => true,
      toWorkerPayload: () => payload,
    } as unknown as DataStore
    const manager = new SchedulerWorkerManager({ workerPath: fixture(workerName) })
    registerSchedulerHandlers(dataStore, manager)
    const handler = (channel: string) =>
      electron.ipcMain.handle.mock.calls.findLast(([name]) => name === channel)?.[1] as (
        event: IpcMainInvokeEvent,
        ...args: unknown[]
      ) => Promise<IpcResult<unknown>>
    return { event, sender, handler }
  }

  it('relays throttled progress and always ends with the final event', async () => {
    const { event, sender, handler } = setup('success.mjs')

    const result = (await handler(IPC_CHANNELS.schedulerRun)(event, {
      daysCount: 5,
      slotsPerDay: 4,
    })) as IpcResult<SchedulerRunResponse>

    expect(result.ok && result.data.success).toBe(true)
    const sent = sender.send.mock.calls.map(([, update]) => update as SchedulerProgress)
    // 1 'preparing' + 50 worker updates + final: throttling keeps far fewer than 52.
    expect(sent.length).toBeLessThan(10)
    expect(sent.at(-1)).toEqual({
      phase: 'completed',
      percent: 100,
      message: 'Schedule generated.',
    })
  })

  it('cancels a running job with scheduler:cancel and reports CANCELLED', async () => {
    const { event, sender, handler } = setup('hang.mjs')

    const run = handler(IPC_CHANNELS.schedulerRun)(event, { daysCount: 5, slotsPerDay: 4 })
    await expect(handler(IPC_CHANNELS.schedulerCancel)(event)).resolves.toEqual({
      ok: true,
      data: null,
    })

    await expect(run).resolves.toMatchObject({ ok: false, error: { code: 'CANCELLED' } })
    expect(sender.send.mock.calls.at(-1)?.[1]).toMatchObject({ phase: 'cancelled' })
  })
})
