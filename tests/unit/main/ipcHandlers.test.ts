import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { IpcMainInvokeEvent } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataStore } from '../../../src/core/store/DataStore'
import type {
  SchedulerWorkerManager,
  WorkerRunOptions,
} from '../../../src/main/workers/workerManager'
import type {
  ImportFileState,
  ImportStatusMap,
  IpcResult,
  SchedulerProgress,
  WorkerRunPayload,
  WorkerRunResult,
} from '../../../src/shared/ipcTypes'

const electron = vi.hoisted(() => ({
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
  dialog: { showSaveDialog: vi.fn(), showOpenDialog: vi.fn() },
  BrowserWindow: Object.assign(
    vi.fn(function () {
      return electron.pdfWindow
    }),
    { fromWebContents: vi.fn(() => null) },
  ),
  pdfWindow: {
    loadFile: vi.fn<(file: string) => Promise<void>>(async () => undefined),
    webContents: { printToPDF: vi.fn(async () => Buffer.from('%PDF-test')) },
    destroy: vi.fn(),
  },
}))
vi.mock('electron', () => electron)

const { IPC_CHANNELS } = await import('../../../src/main/ipc/channels')
const { registerImportHandlers } = await import('../../../src/main/ipc/importHandlers')
const { registerSchedulerHandlers } = await import('../../../src/main/ipc/schedulerHandlers')
const { registerExportHandlers } = await import('../../../src/main/ipc/exportHandlers')
const { registerIpcHandlers } = await import('../../../src/main/ipc')
const { resetIpcSecurity, setAllowedOrigins, trustWebContents } =
  await import('../../../src/main/ipc/security')
const { NotImplementedError } = await import('../../../src/shared/errors')
const { ParseError } = await import('../../../src/core/parser/ParseError')
const { PROGRESS_INTERVAL_MS } = await import('../../../src/main/ipc/progressThrottle')

const APP_ORIGIN = 'app://-'

type Handler = (event: IpcMainInvokeEvent, ...args: unknown[]) => Promise<IpcResult<unknown>>

function handlerFor(channel: string): Handler {
  const call = electron.ipcMain.handle.mock.calls.findLast(([name]) => name === channel)
  expect(call, `handler for ${channel}`).toBeDefined()
  return call?.[1] as Handler
}

let nextWebContentsId = 1

/** A fake IPC event from a window; trusted unless told otherwise. */
function makeEvent(options: { trusted?: boolean; origin?: string; subFrame?: boolean } = {}) {
  const mainFrame = { origin: options.origin ?? APP_ORIGIN }
  const sender = {
    id: nextWebContentsId++,
    mainFrame,
    send: vi.fn(),
    isDestroyed: vi.fn(() => false),
    once: vi.fn(),
  }
  if (options.trusted ?? true) trustWebContents(sender as never)
  const senderFrame = options.subFrame ? { origin: mainFrame.origin } : mainFrame
  return { event: { sender, senderFrame } as unknown as IpcMainInvokeEvent, sender }
}

const fileState: ImportFileState = {
  category: 'students',
  status: 'accepted',
  filePath: '/data/students.csv',
  recordCount: 250,
  issues: [],
}
const statusMap = { students: fileState } as unknown as ImportStatusMap

function makeDataStore(overrides: Partial<Record<keyof DataStore, unknown>> = {}) {
  return {
    importFile: vi.fn(() => fileState),
    removeFile: vi.fn(),
    getStatus: vi.fn(() => statusMap),
    isReady: vi.fn(() => true),
    toWorkerPayload: vi.fn((daysCount: number, slotsPerDay: number): WorkerRunPayload => ({
      studentIds: ['Std_ID_001'],
      courses: [{ courseId: 'CourseCode_01', enrolledStudentIds: ['Std_ID_001'] }],
      classrooms: [{ classroomId: 'Classroom_01', capacity: 40 }],
      daysCount,
      slotsPerDay,
    })),
    ...overrides,
  } as unknown as DataStore & Record<string, ReturnType<typeof vi.fn>>
}

/** What the worker returns; the handler adds the imported catalog (#13). */
const successResponse: WorkerRunResult = {
  success: true,
  schedule: {
    daysCount: 5,
    slotsPerDay: 4,
    assignments: [
      {
        courseId: 'CourseCode_01',
        classroomId: 'Classroom_01',
        timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '09:00' },
        studentIds: ['Std_ID_001'],
      },
    ],
  },
  relaxationsApplied: [],
  conflictReport: null,
  stats: { elapsedMs: 12, backtrackCount: 0, usedClassroomCount: 1, usedDayCount: 1, score: 1 },
  errorMessage: null,
}

/** The catalog the handler adds, taken from makeDataStore().toWorkerPayload. */
const catalog = {
  classrooms: [{ classroomId: 'Classroom_01', capacity: 40 }],
  studentIds: ['Std_ID_001'],
}

type RunImpl = (payload: WorkerRunPayload, options: WorkerRunOptions) => Promise<WorkerRunResult>

function makeWorkerManager(run: RunImpl = async () => successResponse, isRunning = false) {
  return {
    // The real manager resolves with an IpcResult; the helpers above return bare responses.
    run: vi.fn(
      async (
        payload: WorkerRunPayload,
        options: WorkerRunOptions,
      ): Promise<IpcResult<WorkerRunResult>> => ({
        ok: true,
        data: await run(payload, options),
      }),
    ),
    cancel: vi.fn(),
    isRunning: vi.fn(() => isRunning),
  } as unknown as SchedulerWorkerManager & { run: ReturnType<typeof vi.fn> }
}

beforeEach(() => {
  electron.ipcMain.handle.mockClear()
  electron.ipcMain.removeHandler.mockClear()
  resetIpcSecurity()
  setAllowedOrigins([APP_ORIGIN])
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('IPC sender validation', () => {
  it.each([
    ['an untrusted window', { trusted: false }],
    ['a foreign origin', { origin: 'https://evil.example' }],
    ['a sub-frame', { subFrame: true }],
  ])('rejects calls from %s with FORBIDDEN', async (_label, options) => {
    const dataStore = makeDataStore()
    registerImportHandlers(dataStore)
    const { event } = makeEvent(options)

    const result = await handlerFor(IPC_CHANNELS.getImportStatus)(event)

    expect(result).toEqual({ ok: false, error: { code: 'FORBIDDEN', message: expect.any(String) } })
    expect(dataStore.getStatus).not.toHaveBeenCalled()
  })

  it('rejects an event whose senderFrame is gone (null)', async () => {
    registerImportHandlers(makeDataStore())
    const { event } = makeEvent()
    const orphan = { ...event, senderFrame: null } as unknown as IpcMainInvokeEvent

    const result = await handlerFor(IPC_CHANNELS.getImportStatus)(orphan)
    expect(result).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } })
  })
})

describe('import handlers', () => {
  it('imports a valid request through the DataStore', async () => {
    const dataStore = makeDataStore()
    registerImportHandlers(dataStore)
    const request = { category: 'students', filePath: '/data/students.csv' }

    const result = await handlerFor(IPC_CHANNELS.importFile)(makeEvent().event, request)

    expect(result).toEqual({ ok: true, data: fileState })
    expect(dataStore.importFile).toHaveBeenCalledWith('students', '/data/students.csv')
  })

  it.each([
    ['no argument', []],
    ['two arguments', [{ category: 'students', filePath: '/a.csv' }, 'extra']],
    ['a string instead of an object', ['students']],
    ['an array', [['students', '/a.csv']]],
    ['an unknown category', [{ category: 'teachers', filePath: '/a.csv' }]],
    ['a relative path', [{ category: 'students', filePath: 'students.csv' }]],
    ['an empty path', [{ category: 'students', filePath: '' }]],
    ['a non-string path', [{ category: 'students', filePath: 42 }]],
    ['a NUL byte in the path', [{ category: 'students', filePath: '/a\0.csv' }]],
    ['a path that is too long', [{ category: 'students', filePath: `/${'a'.repeat(5000)}` }]],
    ['an unexpected field', [{ category: 'students', filePath: '/a.csv', admin: true }]],
  ])('rejects %s with INVALID_INPUT', async (_label, args) => {
    const dataStore = makeDataStore()
    registerImportHandlers(dataStore)

    const result = await handlerFor(IPC_CHANNELS.importFile)(makeEvent().event, ...args)

    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(dataStore.importFile).not.toHaveBeenCalled()
  })

  it('removes a file and returns the new status', async () => {
    const dataStore = makeDataStore()
    registerImportHandlers(dataStore)

    const result = await handlerFor(IPC_CHANNELS.removeFile)(makeEvent().event, 'courses')

    expect(dataStore.removeFile).toHaveBeenCalledWith('courses')
    expect(result).toEqual({ ok: true, data: statusMap })
  })

  it('maps a DataStore stub (NotImplementedError) to NOT_IMPLEMENTED', async () => {
    const dataStore = makeDataStore({
      getStatus: vi.fn(() => {
        throw new NotImplementedError('D2-4')
      }),
    })
    registerImportHandlers(dataStore)

    const result = await handlerFor(IPC_CHANNELS.getImportStatus)(makeEvent().event)

    expect(result).toEqual({
      ok: false,
      error: { code: 'NOT_IMPLEMENTED', message: 'This feature is not available yet (task D2-4).' },
    })
  })

  it('maps a ParseError to IMPORT_FAILED with its readable message', async () => {
    const dataStore = makeDataStore({
      importFile: vi.fn(() => {
        throw new ParseError('students', 'students.csv', 3, 'Expected a single student ID.')
      }),
    })
    registerImportHandlers(dataStore)
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const result = await handlerFor(IPC_CHANNELS.importFile)(makeEvent().event, {
      category: 'students',
      filePath: '/data/students.csv',
    })

    expect(result).toEqual({
      ok: false,
      error: { code: 'IMPORT_FAILED', message: 'students.csv:3: Expected a single student ID.' },
    })
  })

  it('maps an unexpected error to INTERNAL_ERROR without leaking internals', async () => {
    const dataStore = makeDataStore({
      getStatus: vi.fn(() => {
        throw new Error('secret stack detail /Users/someone')
      }),
    })
    registerImportHandlers(dataStore)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    const result = await handlerFor(IPC_CHANNELS.getImportStatus)(makeEvent().event)

    expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL_ERROR' } })
    expect(JSON.stringify(result)).not.toContain('secret')
    expect(consoleError).toHaveBeenCalledOnce()
  })
})

describe('scheduler:run handler', () => {
  const request = { daysCount: 5, slotsPerDay: 4 }

  it('returns the schedule as plain JSON that survives structuredClone', async () => {
    const dataStore = makeDataStore()
    const workerManager = makeWorkerManager()
    const onScheduleGenerated = vi.fn()
    registerSchedulerHandlers(dataStore, workerManager, onScheduleGenerated)

    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(makeEvent().event, request)

    expect(result).toEqual({ ok: true, data: { ...successResponse, ...catalog } })
    expect(structuredClone(result)).toEqual(result)
    expect(JSON.parse(JSON.stringify(result))).toEqual(result)
    expect(dataStore.toWorkerPayload).toHaveBeenCalledWith(5, 4)
    expect(onScheduleGenerated).toHaveBeenCalledWith(successResponse.schedule)
  })

  it('returns NOT_READY when the input files are not loaded', async () => {
    const workerManager = makeWorkerManager()
    registerSchedulerHandlers(makeDataStore({ isReady: vi.fn(() => false) }), workerManager)

    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(makeEvent().event, request)

    expect(result).toMatchObject({ ok: false, error: { code: 'NOT_READY' } })
    expect(workerManager.run).not.toHaveBeenCalled()
  })

  it('returns BUSY for a second call while a run is active', async () => {
    let finish: (response: WorkerRunResult) => void = () => {}
    let calls = 0
    // The first run stays pending until finish() is called; later runs resolve at once.
    const workerManager = makeWorkerManager(() =>
      ++calls === 1
        ? new Promise<WorkerRunResult>((resolve) => (finish = resolve))
        : Promise.resolve(successResponse),
    )
    registerSchedulerHandlers(makeDataStore(), workerManager)
    const run = handlerFor(IPC_CHANNELS.schedulerRun)

    const first = run(makeEvent().event, request)
    const second = await run(makeEvent().event, request)
    expect(second).toMatchObject({ ok: false, error: { code: 'BUSY' } })

    finish(successResponse)
    await expect(first).resolves.toMatchObject({ ok: true })
    // The run is over, so a new one is accepted again.
    await expect(run(makeEvent().event, request)).resolves.toMatchObject({ ok: true })
    expect(workerManager.run).toHaveBeenCalledTimes(2)
  })

  it('returns BUSY when the worker manager reports a running job', async () => {
    registerSchedulerHandlers(makeDataStore(), makeWorkerManager(undefined, true))
    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(makeEvent().event, request)
    expect(result).toMatchObject({ ok: false, error: { code: 'BUSY' } })
  })

  it.each([
    ['zero days', { daysCount: 0, slotsPerDay: 4 }],
    ['fractional slots', { daysCount: 5, slotsPerDay: 2.5 }],
    ['too many days', { daysCount: 1000, slotsPerDay: 4 }],
    ['a string', { daysCount: '5', slotsPerDay: 4 }],
    ['a missing field', { daysCount: 5 }],
  ])('rejects %s with INVALID_INPUT', async (_label, badRequest) => {
    const workerManager = makeWorkerManager()
    registerSchedulerHandlers(makeDataStore(), workerManager)
    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(makeEvent().event, badRequest)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(workerManager.run).not.toHaveBeenCalled()
  })

  it('maps a failure inside the run to a structured error and a final "failed" event', async () => {
    const workerManager = makeWorkerManager(async () => {
      throw new NotImplementedError('D2-3')
    })
    registerSchedulerHandlers(makeDataStore(), workerManager)
    const { event, sender } = makeEvent()

    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(event, request)

    expect(result).toMatchObject({ ok: false, error: { code: 'NOT_IMPLEMENTED' } })
    expect(sender.send.mock.calls.at(-1)).toEqual([
      IPC_CHANNELS.schedulerProgress,
      expect.objectContaining({ phase: 'failed' }),
    ])
  })

  it('throttles progress to the sender and always delivers the final event', async () => {
    vi.useFakeTimers()
    const updates: SchedulerProgress[] = Array.from({ length: 50 }, (_, i) => ({
      phase: 'searching',
      percent: i * 2,
      message: `Step ${i}`,
    }))
    let finish: () => void = () => {}
    const workerManager = makeWorkerManager(
      (_payload, options) =>
        new Promise<WorkerRunResult>((resolve) => {
          // 50 updates within 5 ms, far faster than the 100 ms interval.
          for (const update of updates) options.onProgress?.(update)
          finish = () => resolve(successResponse)
        }),
    )
    registerSchedulerHandlers(makeDataStore(), workerManager)
    const { event, sender } = makeEvent()

    const pending = handlerFor(IPC_CHANNELS.schedulerRun)(event, request)
    await vi.advanceTimersByTimeAsync(PROGRESS_INTERVAL_MS * 3)
    finish()
    await pending

    const sent = sender.send.mock.calls.map(([channel, payload]) => {
      expect(channel).toBe(IPC_CHANNELS.schedulerProgress)
      return payload as SchedulerProgress
    })
    // First update ('preparing') immediately, then at most one per interval, then the final event.
    expect(sent.length).toBeLessThanOrEqual(4)
    expect(sent[0].phase).toBe('preparing')
    expect(sent).toContainEqual(updates.at(-1))
    expect(sent.at(-1)).toEqual({
      phase: 'completed',
      percent: 100,
      message: 'Schedule generated.',
    })
  })

  it('does not send progress to a window that has been destroyed', async () => {
    registerSchedulerHandlers(makeDataStore(), makeWorkerManager())
    const { event, sender } = makeEvent()
    sender.isDestroyed.mockReturnValue(true)

    await expect(handlerFor(IPC_CHANNELS.schedulerRun)(event, request)).resolves.toMatchObject({
      ok: true,
    })
    expect(sender.send).not.toHaveBeenCalled()
  })

  it('reports an engine "no valid schedule" result as ok data with a final failed event', async () => {
    const noSolution: WorkerRunResult = {
      ...successResponse,
      success: false,
      schedule: null,
      errorMessage: 'No valid schedule exists for these inputs.',
    }
    registerSchedulerHandlers(
      makeDataStore(),
      makeWorkerManager(async () => noSolution),
    )
    const { event, sender } = makeEvent()

    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(event, request)

    expect(result).toEqual({ ok: true, data: { ...noSolution, ...catalog } })
    expect(sender.send.mock.calls.at(-1)?.[1]).toEqual({
      phase: 'failed',
      percent: 100,
      message: 'No valid schedule exists for these inputs.',
    })
  })
})

describe('scheduler:run imported catalog [#13]', () => {
  const request = { daysCount: 5, slotsPerDay: 4 }

  it('adds every imported classroom and student, including those without exams', async () => {
    const payload: WorkerRunPayload = {
      studentIds: ['Std_ID_001', 'Std_ID_002', 'Std_ID_250'],
      courses: [{ courseId: 'CourseCode_01', enrolledStudentIds: ['Std_ID_001'] }],
      classrooms: [
        { classroomId: 'Classroom_01', capacity: 40 },
        { classroomId: 'Classroom_02', capacity: 25 },
      ],
      daysCount: 5,
      slotsPerDay: 4,
    }
    registerSchedulerHandlers(
      makeDataStore({ toWorkerPayload: vi.fn(() => payload) }),
      makeWorkerManager(),
    )

    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(makeEvent().event, request)

    expect(result).toMatchObject({
      ok: true,
      data: {
        classrooms: payload.classrooms,
        studentIds: ['Std_ID_001', 'Std_ID_002', 'Std_ID_250'],
      },
    })
    expect(structuredClone(result)).toEqual(result)
  })

  it('adds the catalog to a "no valid schedule" result too', async () => {
    registerSchedulerHandlers(
      makeDataStore(),
      makeWorkerManager(async () => ({ ...successResponse, success: false, schedule: null })),
    )

    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(makeEvent().event, request)

    expect(result).toMatchObject({ ok: true, data: { success: false, ...catalog } })
  })

  it('returns a worker error unchanged, without a catalog', async () => {
    const error = { code: 'ENGINE_ERROR', message: 'The scheduling engine stopped.' } as const
    const workerManager = makeWorkerManager()
    workerManager.run.mockResolvedValueOnce({ ok: false, error })
    registerSchedulerHandlers(makeDataStore(), workerManager)

    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(makeEvent().event, request)

    expect(result).toEqual({ ok: false, error })
  })
})

describe('scheduler:run with worker errors', () => {
  it.each([
    ['TIMEOUT', 'failed'],
    ['WORKER_CRASHED', 'failed'],
    ['ENGINE_ERROR', 'failed'],
    ['CANCELLED', 'cancelled'],
  ] as const)('passes %s through and ends with a "%s" event', async (code, phase) => {
    const workerManager = makeWorkerManager()
    workerManager.run.mockResolvedValueOnce({ ok: false, error: { code, message: `${code} text` } })
    registerSchedulerHandlers(makeDataStore(), workerManager)
    const { event, sender } = makeEvent()

    const result = await handlerFor(IPC_CHANNELS.schedulerRun)(event, {
      daysCount: 5,
      slotsPerDay: 4,
    })

    expect(result).toEqual({ ok: false, error: { code, message: `${code} text` } })
    expect(sender.send.mock.calls.at(-1)?.[1]).toEqual({
      phase,
      percent: null,
      message: `${code} text`,
    })
  })
})

describe('scheduler:cancel handler', () => {
  it('cancels through the worker manager and returns ok(null)', async () => {
    const workerManager = makeWorkerManager()
    registerSchedulerHandlers(makeDataStore(), workerManager)

    const result = await handlerFor(IPC_CHANNELS.schedulerCancel)(makeEvent().event)

    expect(result).toEqual({ ok: true, data: null })
    expect(workerManager.cancel).toHaveBeenCalledOnce()
  })

  it('rejects arguments and foreign senders', async () => {
    registerSchedulerHandlers(makeDataStore(), makeWorkerManager())
    const cancel = handlerFor(IPC_CHANNELS.schedulerCancel)
    await expect(cancel(makeEvent().event, 'now')).resolves.toMatchObject({
      error: { code: 'INVALID_INPUT' },
    })
    await expect(cancel(makeEvent({ trusted: false }).event)).resolves.toMatchObject({
      error: { code: 'FORBIDDEN' },
    })
  })
})

describe('export handler wiring', () => {
  it('rejects an unknown format and returns NOT_READY when no schedule exists yet', async () => {
    registerExportHandlers({} as never, () => null)
    const handler = handlerFor(IPC_CHANNELS.exportSchedule)
    const detailedHandler = handlerFor(IPC_CHANNELS.exportDetailed)

    await expect(handler(makeEvent().event, 'docx')).resolves.toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    })
    await expect(handler(makeEvent().event, 'csv')).resolves.toMatchObject({
      ok: false,
      error: { code: 'NOT_READY' },
    })
    await expect(
      detailedHandler(makeEvent().event, { format: 'xlsx', scope: 'course' }),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    })
    await expect(
      detailedHandler(makeEvent().event, { format: 'xlsx', scope: 'course', targetId: 'C1' }),
    ).resolves.toMatchObject({
      ok: false,
      error: { code: 'NOT_READY' },
    })
  })

  describe('CSV and Excel [D2-5]', () => {
    const schedule = { daysCount: 1, slotsPerDay: 1, assignments: [] } as never
    const settings = { export: { csvDelimiter: ';' } } as never
    function makeService(tableCount = 1) {
      return {
        buildScopedTables: vi.fn(() => Array.from({ length: tableCount }, () => ({}))),
        exportDetailedCsv: vi.fn(async () => []),
        exportDetailedExcel: vi.fn(async () => undefined),
      }
    }

    beforeEach(() => {
      electron.dialog.showSaveDialog.mockReset()
      electron.dialog.showOpenDialog.mockReset()
    })

    it('saves an Excel workbook with the request and the imported data', async () => {
      const service = makeService()
      registerExportHandlers(service as never, () => schedule, {
        getClassrooms: () => [{ classroomId: 'R1', capacity: 10 }],
        getStudentIds: () => ['S1'],
        getSettings: () => settings,
      })
      electron.dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: '/out/a.xlsx' })

      const result = await handlerFor(IPC_CHANNELS.exportDetailed)(makeEvent().event, {
        format: 'xlsx',
        scope: 'course',
        targetId: 'C1',
        language: 'tr',
      })

      expect(result).toEqual({ ok: true, data: { saved: true, filePath: '/out/a.xlsx' } })
      expect(electron.dialog.showSaveDialog.mock.calls[0][0]).toMatchObject({
        defaultPath: 'exam-schedule-course-C1.xlsx',
      })
      expect(service.exportDetailedExcel).toHaveBeenCalledWith(schedule, '/out/a.xlsx', {
        scope: 'course',
        targetId: 'C1',
        dayIndex: undefined,
        language: 'tr',
        classrooms: [{ classroomId: 'R1', capacity: 10 }],
        studentIds: ['S1'],
        settings,
      })
    })

    it('saves a single-table CSV to one file and reports a cancelled dialog', async () => {
      const service = makeService(1)
      registerExportHandlers(service as never, () => schedule)
      const handler = handlerFor(IPC_CHANNELS.exportDetailed)

      electron.dialog.showSaveDialog.mockResolvedValueOnce({ canceled: true, filePath: '' })
      await expect(
        handler(makeEvent().event, { format: 'csv', scope: 'students' }),
      ).resolves.toEqual({ ok: true, data: { saved: false, filePath: null } })
      expect(service.exportDetailedCsv).not.toHaveBeenCalled()

      electron.dialog.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: '/out/s.csv',
      })
      await expect(
        handler(makeEvent().event, { format: 'csv', scope: 'students' }),
      ).resolves.toMatchObject({
        ok: true,
        data: { saved: true, filePath: '/out/s.csv' },
      })
      expect(electron.dialog.showOpenDialog).not.toHaveBeenCalled()
    })

    it('asks for a folder when the CSV export has several tables', async () => {
      const service = makeService(3)
      registerExportHandlers(service as never, () => schedule)
      electron.dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/out/dir'] })

      const result = await handlerFor(IPC_CHANNELS.exportSchedule)(makeEvent().event, 'csv')

      expect(result).toEqual({ ok: true, data: { saved: true, filePath: '/out/dir' } })
      expect(electron.dialog.showSaveDialog).not.toHaveBeenCalled()
      expect(service.exportDetailedCsv).toHaveBeenCalledWith(
        schedule,
        '/out/dir',
        expect.objectContaining({ scope: 'full' }),
      )
    })
  })
})

describe('registerIpcHandlers', () => {
  it('registers every invoke channel exactly once, even when called again', () => {
    const dependencies = {
      dataStore: makeDataStore(),
      workerManager: makeWorkerManager(),
      exportService: {} as never,
      getLastSchedule: () => null,
      onScheduleGenerated: () => {},
    }
    registerIpcHandlers(dependencies)
    registerIpcHandlers(dependencies)

    const channels = electron.ipcMain.handle.mock.calls.map(([channel]) => channel as string)
    expect(channels.sort()).toEqual(
      [
        IPC_CHANNELS.importFile,
        IPC_CHANNELS.removeFile,
        IPC_CHANNELS.getImportStatus,
        IPC_CHANNELS.getDataset,
        IPC_CHANNELS.mutateDataset,
        IPC_CHANNELS.exportDataset,
        IPC_CHANNELS.getSettings,
        IPC_CHANNELS.saveSettings,
        IPC_CHANNELS.resetSettings,
        IPC_CHANNELS.schedulerRun,
        IPC_CHANNELS.schedulerCancel,
        IPC_CHANNELS.exportSchedule,
        IPC_CHANNELS.exportDetailed,
      ].sort(),
    )
  })

  describe('PDF [D2-6]', () => {
    const schedule = { daysCount: 1, slotsPerDay: 1, assignments: [] } as never

    beforeEach(() => {
      electron.dialog.showSaveDialog.mockReset()
      electron.pdfWindow.loadFile.mockClear()
      electron.pdfWindow.webContents.printToPDF.mockClear()
      electron.pdfWindow.destroy.mockClear()
      electron.BrowserWindow.mockClear()
    })

    it('prints the scoped HTML in a hidden window and writes the PDF', async () => {
      const service = { buildScopedPrintableHtml: vi.fn(() => '<html>schedule</html>') }
      registerExportHandlers(service as never, () => schedule)
      const target = join(mkdtempSync(join(tmpdir(), 'pdf-handler-')), 'out.pdf')
      electron.dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: target })

      const result = await handlerFor(IPC_CHANNELS.exportDetailed)(makeEvent().event, {
        format: 'pdf',
        scope: 'student',
        targetId: 'S1',
      })

      expect(result).toEqual({ ok: true, data: { saved: true, filePath: target } })
      expect(electron.dialog.showSaveDialog.mock.calls[0][0]).toMatchObject({
        defaultPath: 'exam-schedule-student-S1.pdf',
      })
      expect(electron.BrowserWindow).toHaveBeenCalledWith(
        expect.objectContaining({
          show: false,
          webPreferences: expect.objectContaining({ sandbox: true, javascript: false }),
        }),
      )
      const htmlPath = electron.pdfWindow.loadFile.mock.calls[0][0]
      expect(existsSync(htmlPath)).toBe(false)
      expect(electron.pdfWindow.webContents.printToPDF).toHaveBeenCalledWith(
        expect.objectContaining({ pageSize: 'A4', printBackground: true }),
      )
      expect(readFileSync(target, 'utf8')).toBe('%PDF-test')
      expect(electron.pdfWindow.destroy).toHaveBeenCalledTimes(1)
    })

    it('closes the hidden window when printing fails', async () => {
      const service = { buildScopedPrintableHtml: vi.fn(() => '<html></html>') }
      registerExportHandlers(service as never, () => schedule)
      electron.dialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: '/x/out.pdf' })
      electron.pdfWindow.webContents.printToPDF.mockRejectedValueOnce(new Error('print failed'))

      const result = await handlerFor(IPC_CHANNELS.exportDetailed)(makeEvent().event, {
        format: 'pdf',
        scope: 'full',
      })

      expect(result).toMatchObject({ ok: false })
      expect(electron.pdfWindow.destroy).toHaveBeenCalledTimes(1)
    })

    it('does not print when the save dialog is cancelled', async () => {
      const service = { buildScopedPrintableHtml: vi.fn() }
      registerExportHandlers(service as never, () => schedule)
      electron.dialog.showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' })

      await expect(
        handlerFor(IPC_CHANNELS.exportDetailed)(makeEvent().event, {
          format: 'pdf',
          scope: 'full',
        }),
      ).resolves.toEqual({ ok: true, data: { saved: false, filePath: null } })
      expect(service.buildScopedPrintableHtml).not.toHaveBeenCalled()
      expect(electron.BrowserWindow).not.toHaveBeenCalled()
    })
  })
})
