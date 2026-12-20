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
      classrooms: [{ classroomId: 'Classroom_01', capacity: 40 }],
      studentIds: ['Std_ID_001'],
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
      lastRunError: error,
      running: false,
      schedule: null,
      toasts: [{ kind: 'error', text: error.message }],
    })
  })

  it('persists timeout errors in lastRunError and clears them on a subsequent successful run', async () => {
    const timeoutError = {
      code: 'TIMEOUT' as const,
      message: 'The scheduler did not finish within 60 seconds and was stopped.',
    }
    stubScheduler(async () => ({ ok: false, error: timeoutError }))

    await useAppStore.getState().runScheduler()
    expect(useAppStore.getState().lastResult).toBeNull()
    expect(useAppStore.getState().lastRunError).toEqual(timeoutError)

    stubScheduler(async () => ({ ok: true, data: generated() }))
    await useAppStore.getState().runScheduler()
    expect(useAppStore.getState().lastRunError).toBeNull()
    expect(useAppStore.getState().lastResult?.success).toBe(true)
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
  classrooms: [],
  studentIds: [],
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
      lastRunError: error,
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
      lastRunError: { code: 'INTERNAL_ERROR', message: 'IPC channel closed' },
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

describe('renderer file import [D5-2]', () => {
  it('surfaces the parser explanation of a rejected file and unlocks the controls', async () => {
    const reason = 'Classrooms.csv line 3: Capacity of Classroom_02 must be a positive integer.'
    vi.stubGlobal('window', {
      api: {
        importFile: async () => ({ ok: false, error: { code: 'IMPORT_FAILED', message: reason } }),
      },
    })

    await expect(
      useAppStore.getState().importFile('classrooms', '/data/Classrooms.csv'),
    ).rejects.toThrow(reason)
    expect(useAppStore.getState().importing).toBe(false)
  })

  it('replaces a file and clears the previous schedule', async () => {
    const accepted = {
      category: 'students' as const,
      status: 'accepted' as const,
      filePath: '/data/new.csv',
      recordCount: 250,
      issues: [],
    }
    const importFile = vi.fn(async () => ({ ok: true as const, data: accepted }))
    const missing = { status: 'missing' as const, filePath: null, recordCount: 0, issues: [] }
    const others = {
      courses: { ...missing, category: 'courses' as const },
      classrooms: { ...missing, category: 'classrooms' as const },
      attendance: { ...missing, category: 'attendance' as const },
    }
    const getImportStatus = async () => ({
      ok: true as const,
      data: { students: accepted, ...others },
    })
    vi.stubGlobal('window', { api: { importFile, getImportStatus } })
    useAppStore.setState({
      importStatus: {
        students: { ...missing, category: 'students', status: 'accepted', filePath: '/old.csv' },
        ...others,
      },
      schedule: { daysCount: 1, slotsPerDay: 1, assignments: [] },
    })

    await useAppStore.getState().importFile('students', '/data/new.csv')

    expect(importFile).toHaveBeenCalledWith({ category: 'students', filePath: '/data/new.csv' })
    expect(useAppStore.getState().importStatus?.students).toEqual(accepted)
    expect(useAppStore.getState().schedule).toBeNull()
  })

  it('refreshes the other cards after an import [D2-4]', async () => {
    const missing = { status: 'missing' as const, filePath: null, recordCount: 0, issues: [] }
    const accepted = (category: 'students' | 'courses' | 'classrooms') => ({
      ...missing,
      category,
      status: 'accepted' as const,
      filePath: `/data/${category}.csv`,
      recordCount: 1,
    })
    // importing the students file makes the attendance file fail the cross-file check
    const attendance = {
      ...missing,
      category: 'attendance' as const,
      status: 'rejected' as const,
      filePath: '/data/attendance.csv',
      issues: [
        {
          severity: 'error' as const,
          fileName: 'attendance.csv',
          lineNumber: null,
          message:
            '1 student ID(s) in the attendance lists are not in the students file: Std_ID_999.',
        },
      ],
    }
    const status = {
      students: accepted('students'),
      courses: accepted('courses'),
      classrooms: accepted('classrooms'),
      attendance,
    }
    vi.stubGlobal('window', {
      api: {
        importFile: async () => ({ ok: true as const, data: status.students }),
        getImportStatus: async () => ({ ok: true as const, data: status }),
      },
    })
    useAppStore.setState({
      importStatus: { ...status, attendance: { ...attendance, status: 'accepted', issues: [] } },
    })

    await useAppStore.getState().importFile('students', '/data/students.csv')

    expect(useAppStore.getState().importStatus?.attendance).toEqual(attendance)
  })

  it('updates the card even when initial importStatus was null [#18]', async () => {
    const accepted = {
      category: 'students' as const,
      status: 'accepted' as const,
      filePath: '/data/students.csv',
      recordCount: 10,
      issues: [],
    }
    vi.stubGlobal('window', {
      api: {
        importFile: async () => ({ ok: true as const, data: accepted }),
        getImportStatus: async () => ({
          ok: false as const,
          error: { code: 'INTERNAL_ERROR' as const, message: 'temporary failure' },
        }),
      },
    })
    useAppStore.setState({ importStatus: null })

    await useAppStore.getState().importFile('students', '/data/students.csv')

    expect(useAppStore.getState().importStatus?.students).toEqual(accepted)
    expect(useAppStore.getState().importStatus?.courses.status).toBe('missing')
  })

  it('allows dismissing a finished progress banner without hiding a running one', () => {
    useAppStore.setState({
      running: true,
      progress: { phase: 'searching', percent: 40, message: 'Searching' },
    })
    useAppStore.getState().dismissProgress()
    expect(useAppStore.getState().progress.phase).toBe('searching')

    useAppStore.setState({
      running: false,
      progress: { phase: 'completed', percent: 100, message: 'Schedule generated.' },
    })
    useAppStore.getState().dismissProgress()
    expect(useAppStore.getState().progress.phase).toBe('idle')
  })
})
