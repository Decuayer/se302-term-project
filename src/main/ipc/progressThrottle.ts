/**
 * @file progressThrottle.ts
 * @module main/ipc
 *
 * Responsibility: Limits scheduler:progress events to a rate the renderer can handle
 * (at most one per interval, ~10/s by default) while always delivering the latest update
 * and the final completion event (FR-09).
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 * References: architecture.png ('scheduler:progress'), SRS FR-09, NFR-02
 */
import type { SchedulerProgress } from '../../shared/ipcTypes'

/** Default minimum time between two progress events (10 events per second). */
export const PROGRESS_INTERVAL_MS = 100

export interface ProgressThrottle {
  /** Queues an update; sent now or at the end of the current interval (latest one wins). */
  push(progress: SchedulerProgress): void
  /** Drops any pending update and sends the final event immediately. Later pushes are ignored. */
  finish(progress: SchedulerProgress): void
}

export function createProgressThrottle(
  send: (progress: SchedulerProgress) => void,
  intervalMs: number = PROGRESS_INTERVAL_MS,
): ProgressThrottle {
  let lastSentAt = Number.NEGATIVE_INFINITY
  let pending: SchedulerProgress | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let finished = false

  const emit = (progress: SchedulerProgress) => {
    lastSentAt = Date.now()
    send(progress)
  }

  const flushPending = () => {
    timer = null
    if (pending && !finished) {
      const next = pending
      pending = null
      emit(next)
    }
  }

  return {
    push(progress) {
      if (finished) return
      const wait = lastSentAt + intervalMs - Date.now()
      if (wait <= 0 && timer === null) {
        emit(progress)
        return
      }
      pending = progress
      timer ??= setTimeout(flushPending, Math.max(wait, 0))
    },
    finish(progress) {
      if (finished) return
      finished = true
      pending = null
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      emit(progress)
    },
  }
}
