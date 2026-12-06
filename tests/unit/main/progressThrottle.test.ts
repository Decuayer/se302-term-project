import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createProgressThrottle,
  PROGRESS_INTERVAL_MS,
} from '../../../src/main/ipc/progressThrottle'
import type { SchedulerProgress } from '../../../src/shared/ipcTypes'

const step = (percent: number): SchedulerProgress => ({
  phase: 'searching',
  percent,
  message: `${percent}%`,
})
const done: SchedulerProgress = { phase: 'completed', percent: 100, message: 'Done.' }

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('createProgressThrottle', () => {
  it('sends the first update immediately', () => {
    const send = vi.fn()
    createProgressThrottle(send).push(step(1))
    expect(send).toHaveBeenCalledExactlyOnceWith(step(1))
  })

  it('sends at most one update per interval and keeps the latest one', () => {
    const send = vi.fn()
    const throttle = createProgressThrottle(send)

    for (let percent = 1; percent <= 30; percent += 1) throttle.push(step(percent))
    expect(send).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(PROGRESS_INTERVAL_MS)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith(step(30))
  })

  it('keeps the rate at or below 10 events per second under a flood of updates', () => {
    const send = vi.fn()
    const throttle = createProgressThrottle(send)

    // One update every millisecond for one second.
    for (let ms = 0; ms < 1000; ms += 1) {
      throttle.push(step(ms / 10))
      vi.advanceTimersByTime(1)
    }

    expect(send.mock.calls.length).toBeLessThanOrEqual(11)
    expect(send.mock.calls.length).toBeGreaterThanOrEqual(9)
  })

  it('finish() drops the pending update and delivers the final event immediately', () => {
    const send = vi.fn()
    const throttle = createProgressThrottle(send)
    throttle.push(step(1))
    throttle.push(step(2))

    throttle.finish(done)
    vi.advanceTimersByTime(PROGRESS_INTERVAL_MS * 5)

    expect(send.mock.calls).toEqual([[step(1)], [done]])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('ignores updates after finish()', () => {
    const send = vi.fn()
    const throttle = createProgressThrottle(send)
    throttle.finish(done)
    throttle.push(step(5))
    throttle.finish(done)
    vi.advanceTimersByTime(PROGRESS_INTERVAL_MS)
    expect(send).toHaveBeenCalledExactlyOnceWith(done)
  })
})
