/**
 * @file workerManager.ts
 * @module main/workers
 *
 * Responsibility: Starts the scheduler worker thread, relays its progress/result
 * messages to the caller, and supports cancellation and timeouts, so the CSP solver
 * never blocks the Electron main thread (NFR-02).
 *
 * Every run settles exactly once with an IpcResult: the worker's result, its error, or
 * BUSY / CANCELLED / TIMEOUT / WORKER_CRASHED. A run never rejects, and afterwards all
 * listeners and timers are removed and the worker is terminated.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-4
 * References: architecture.png (Main Process & Worker Thread), SRS NFR-02, FR-09
 */
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import type {
  IpcResult,
  SchedulerProgress,
  SchedulerRunResponse,
  WorkerRequest,
  WorkerResponse,
  WorkerRunPayload,
} from '../../shared/ipcTypes'
import { SCHEDULER_TIMEOUT_MS } from '../config'

/**
 * Bundled worker file emitted next to main.js (see nextron.config.ts). In a packaged app
 * both files live inside app.asar; Electron 45 loads worker scripts from the archive
 * (verified with an electron-builder build), so no asarUnpack entry is needed.
 */
export const SCHEDULER_WORKER_PATH = path.join(import.meta.dirname, 'schedulerWorker.js')

export interface WorkerRunOptions {
  onProgress?: (progress: SchedulerProgress) => void
  /** Abort the run after this many milliseconds. */
  timeoutMs?: number
}

export interface SchedulerWorkerManagerOptions {
  /** Script run in the worker; defaults to SCHEDULER_WORKER_PATH. */
  workerPath?: string
  /** Default for WorkerRunOptions.timeoutMs. */
  timeoutMs?: number
}

type RunResult = IpcResult<SchedulerRunResponse>

/** Narrows an untrusted message from the worker to a WorkerResponse. */
function isWorkerResponse(message: unknown): message is WorkerResponse {
  if (typeof message !== 'object' || message === null) return false
  const { type, payload } = message as { type?: unknown; payload?: unknown }
  return (
    (type === 'progress' || type === 'result' || type === 'error') &&
    typeof payload === 'object' &&
    payload !== null
  )
}

const failure = (
  code: 'CANCELLED' | 'TIMEOUT' | 'WORKER_CRASHED' | 'BUSY' | 'INTERNAL_ERROR',
  message: string,
): RunResult => ({
  ok: false,
  error: { code, message },
})

export class SchedulerWorkerManager {
  protected activeWorker: Worker | null = null
  /** Ends the active run with the given result; null when idle. */
  private stopActiveRun: ((result: RunResult) => Promise<void>) | null = null
  private readonly workerPath: string
  private readonly defaultTimeoutMs: number

  constructor(options: SchedulerWorkerManagerOptions = {}) {
    this.workerPath = options.workerPath ?? SCHEDULER_WORKER_PATH
    this.defaultTimeoutMs = options.timeoutMs ?? SCHEDULER_TIMEOUT_MS
  }

  /**
   * Runs one scheduling job in a new worker thread. Only one run at a time.
   * @returns the worker's result or a structured error; never rejects
   */
  run(payload: WorkerRunPayload, options: WorkerRunOptions = {}): Promise<RunResult> {
    if (this.activeWorker) {
      return Promise.resolve(
        failure(
          'BUSY',
          'A schedule is already being generated. Wait for it to finish or cancel it.',
        ),
      )
    }

    let worker: Worker
    try {
      worker = new Worker(this.workerPath)
    } catch {
      return Promise.resolve(
        failure(
          'WORKER_CRASHED',
          'The scheduler could not be started. Please restart the application.',
        ),
      )
    }
    this.activeWorker = worker
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs

    return new Promise<RunResult>((resolve) => {
      let settled = false

      const onMessage = (message: unknown) => {
        if (!isWorkerResponse(message)) {
          void settle(failure('INTERNAL_ERROR', 'The scheduler sent an unreadable reply.'))
          return
        }
        if (message.type === 'progress') options.onProgress?.(message.payload)
        else if (message.type === 'result') void settle({ ok: true, data: message.payload })
        else void settle({ ok: false, error: message.payload })
      }
      const onError = () => {
        void settle(
          failure('WORKER_CRASHED', 'The scheduler stopped unexpectedly. Please try again.'),
        )
      }
      const onMessageError = () => {
        void settle(failure('INTERNAL_ERROR', 'The scheduler sent an unreadable reply.'))
      }
      const onExit = () => {
        // Exiting before a result (with any exit code) means the worker died.
        void settle(
          failure('WORKER_CRASHED', 'The scheduler stopped unexpectedly. Please try again.'),
        )
      }
      const timer = setTimeout(() => {
        const seconds = Math.ceil(timeoutMs / 1000)
        void settle(
          failure(
            'TIMEOUT',
            `The scheduler did not finish within ${seconds} ${seconds === 1 ? 'second' : 'seconds'} and was stopped.`,
          ),
        )
      }, timeoutMs)

      /** Settles once: cleans up, terminates the worker, then resolves. */
      const settle = async (result: RunResult): Promise<void> => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        worker.off('message', onMessage)
        worker.off('error', onError)
        worker.off('messageerror', onMessageError)
        worker.off('exit', onExit)
        // A late 'error' event after settling must not become an uncaught exception.
        const ignoreLateError = () => {}
        worker.on('error', ignoreLateError)
        worker.once('exit', () => worker.off('error', ignoreLateError))
        this.activeWorker = null
        this.stopActiveRun = null
        try {
          await worker.terminate()
        } catch {
          // The worker is already gone; nothing else to release.
        }
        resolve(result)
      }

      this.stopActiveRun = settle
      worker.on('message', onMessage)
      worker.on('error', onError)
      worker.on('messageerror', onMessageError)
      worker.on('exit', onExit)
      const request: WorkerRequest = { type: 'run', payload }
      worker.postMessage(request)
    })
  }

  /** Stops the active run (it settles with CANCELLED); does nothing when idle. */
  async cancel(): Promise<void> {
    await this.stopActiveRun?.(failure('CANCELLED', 'Scheduling was cancelled.'))
  }

  isRunning(): boolean {
    return this.activeWorker !== null
  }
}
