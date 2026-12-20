import { examDates, configuredTime } from '../../core/config/examPeriod'
import { DEFAULT_SCHEDULER_CONFIG } from '../../core/config/defaults'
/**
 * @file schedulerHandlers.ts
 * @module main/ipc
 *
 * Responsibility: IPC handlers that start and cancel a scheduling run. The run is
 * delegated to the worker thread so the UI stays responsive; progress is pushed to
 * the renderer on the `scheduler:progress` channel.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3, D1-4
 * References: architecture.png (ipcRenderer.invoke('scheduler:run'), 'scheduler:progress',
 *             Validated Schedule JSON), SRS FR-08, FR-09, NFR-02
 */
import type { IpcMainInvokeEvent } from 'electron'
import { toSchedulerConfig, type AppSettings } from '../../core/config/settings'
import type { DataStore } from '../../core/store/DataStore'
import type {
  IpcResult,
  ScheduleDto,
  SchedulerProgress,
  SchedulerRunRequest,
  SchedulerRunResponse,
} from '../../shared/ipcTypes'
import type { SchedulerWorkerManager } from '../workers/workerManager'
import { IPC_CHANNELS } from './channels'
import { fail, handleInvoke, logUnexpectedError, ok, toIpcError } from './invoke'
import { createProgressThrottle } from './progressThrottle'
import { toSchedulerRunResponse } from './scheduleMapping'
import { MAX_DAYS_COUNT, MAX_SLOTS_PER_DAY, parseNoArgs, parseSchedulerRunArgs } from './validators'

/** Tracks the single run that may be active at a time. */
interface RunState {
  running: boolean
  onScheduleGenerated: (schedule: ScheduleDto) => void
  getSettings?: () => AppSettings
}

export function registerSchedulerHandlers(
  dataStore: DataStore,
  workerManager: SchedulerWorkerManager,
  onScheduleGenerated: (schedule: ScheduleDto) => void = () => {},
  getSettings?: () => AppSettings,
): void {
  const state: RunState = { running: false, onScheduleGenerated, getSettings }
  handleInvoke(IPC_CHANNELS.schedulerRun, {
    parse: (args) => {
      const settings = getSettings?.()
      const maxDays = Math.max(MAX_DAYS_COUNT, settings?.relaxation.maxDaysCount ?? MAX_DAYS_COUNT)
      const maxSlots = Math.max(
        MAX_SLOTS_PER_DAY,
        settings?.relaxation.maxSlotsPerDay ?? MAX_SLOTS_PER_DAY,
      )
      return parseSchedulerRunArgs(args, maxDays, maxSlots)
    },
    run: (event, request) => handleRunScheduler(dataStore, workerManager, state, event, request),
  })
  handleInvoke(IPC_CHANNELS.schedulerCancel, {
    parse: parseNoArgs,
    run: () => handleCancelScheduler(workerManager),
  })
}

async function handleRunScheduler(
  dataStore: DataStore,
  workerManager: SchedulerWorkerManager,
  state: RunState,
  event: IpcMainInvokeEvent,
  request: SchedulerRunRequest,
): Promise<IpcResult<SchedulerRunResponse>> {
  if (state.running || workerManager.isRunning()) {
    return fail(
      'BUSY',
      'A schedule is already being generated. Wait for it to finish or cancel it.',
    )
  }
  if (!dataStore.isReady()) {
    return fail('NOT_READY', 'Import all four input files before generating the schedule.')
  }

  // Set synchronously, before the first await, so a second call is answered with BUSY.
  state.running = true
  const sender = event.sender
  const progress = createProgressThrottle((update) => {
    if (!sender.isDestroyed()) sender.send(IPC_CHANNELS.schedulerProgress, update)
  })

  let result: IpcResult<SchedulerRunResponse>
  try {
    progress.push({ phase: 'preparing', percent: 0, message: 'Preparing the input data…' })
    const payload = dataStore.toWorkerPayload(request.daysCount, request.slotsPerDay)
    const settings = state.getSettings?.()
    if (settings) {
      payload.config = toSchedulerConfig(settings)
    }
    const timeoutMs = settings ? settings.system.schedulerTimeoutSec * 1000 : undefined
    const workerResult = await workerManager.run(
      payload,
      timeoutMs !== undefined
        ? { onProgress: progress.push, timeoutMs }
        : { onProgress: progress.push },
    )
    result = workerResult.ok ? ok(toSchedulerRunResponse(workerResult.data, payload)) : workerResult
    if (result.ok && result.data.success && result.data.schedule) {
      const schedule = result.data.schedule
      const labels = settings?.period.slotLabels ?? DEFAULT_SCHEDULER_CONFIG.slotLabels
      if (
        request.period &&
        (schedule.daysCount > request.daysCount ||
          schedule.slotsPerDay > request.slotsPerDay ||
          Array.from({ length: schedule.slotsPerDay }, (_, i) => labels[i]).some(
            (label) => !configuredTime(label),
          ))
      ) {
        result = ok({
          ...result.data,
          requiredPeriod: { daysCount: schedule.daysCount, slotsPerDay: schedule.slotsPerDay },
          success: false,
          schedule: null,
          errorMessage: 'Required period: ' + schedule.daysCount + ' × ' + schedule.slotsPerDay,
        })
      } else {
        if (request.period)
          schedule.period = {
            ...request.period,
            dates: examDates(request.period),
            slotLabels: labels.slice(0, schedule.slotsPerDay),
          }
        state.onScheduleGenerated(schedule)
      }
    }
  } catch (error) {
    logUnexpectedError(IPC_CHANNELS.schedulerRun, error)
    result = { ok: false, error: toIpcError(error) }
  } finally {
    state.running = false
  }

  progress.finish(toFinalProgress(result))
  return result
}

/** The last progress event of a run; always delivered, even when the run failed. */
export function toFinalProgress(result: IpcResult<SchedulerRunResponse>): SchedulerProgress {
  if (result.ok) {
    return result.data.success
      ? { phase: 'completed', percent: 100, message: 'Schedule generated.' }
      : {
          phase: 'failed',
          percent: 100,
          message: result.data.errorMessage ?? 'No valid schedule could be generated.',
        }
  }
  if (result.error.code === 'CANCELLED') {
    return { phase: 'cancelled', percent: null, message: result.error.message }
  }
  return { phase: 'failed', percent: null, message: result.error.message }
}

/** Cancelling when nothing is running is a harmless no-op. */
async function handleCancelScheduler(
  workerManager: SchedulerWorkerManager,
): Promise<IpcResult<null>> {
  await workerManager.cancel()
  return ok(null)
}
