/**
 * @file useAppStore.ts
 * @module renderer/store
 *
 * Responsibility: Global UI state shared by all screens: import status of the four
 * input files, scheduling parameters and status, the last schedule and the toast
 * queue. All data comes from the main process through `window.api`.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 * Consumers: every page under src/renderer/pages
 * References: SRS FR-06..FR-13, Sec. 6
 */
import { create } from 'zustand'
import { DEFAULT_SCHEDULER_CONFIG } from '../../core/config/defaults'
import type {
  ImportStatusMap,
  InputCategory,
  IpcResult,
  ScheduleDto,
  SchedulerProgress,
  SchedulerRunResponse,
} from '../../shared/ipcTypes'

export interface ToastMessage {
  id: number
  kind: 'success' | 'error' | 'warning' | 'info'
  text: string
}

export interface AppState {
  importStatus: ImportStatusMap | null
  daysCount: number
  slotsPerDay: number
  progress: SchedulerProgress
  running: boolean
  importing: boolean
  lastResult: SchedulerRunResponse | null
  schedule: ScheduleDto | null
  toasts: ToastMessage[]

  refreshImportStatus(): Promise<IpcResult<ImportStatusMap>>
  importFile(category: InputCategory, filePath: string): Promise<void>
  removeFile(category: InputCategory): Promise<void>
  setPeriod(daysCount: number, slotsPerDay: number): void
  runScheduler(): Promise<void>
  cancelScheduler(): Promise<void>
  pushToast(kind: ToastMessage['kind'], text: string): void
  dismissToast(id: number): void
}

function unwrap<T>(result: IpcResult<T>): T {
  if (!result.ok) throw new Error(result.error.message)
  return result.data
}

const config = DEFAULT_SCHEDULER_CONFIG
let nextToastId = 0

export const useAppStore = create<AppState>()((set, get) => ({
  importStatus: null,
  daysCount: config.daysCount,
  slotsPerDay: config.slotsPerDay,
  progress: { phase: 'idle', percent: null, message: '' },
  running: false,
  importing: false,
  lastResult: null,
  schedule: null,
  toasts: [],

  refreshImportStatus: async () => {
    const result = await window.api.getImportStatus()
    if (result.ok) set({ importStatus: result.data })
    return result
  },
  importFile: async (category, filePath) => {
    if (get().running || get().importing) return
    set({ importing: true })
    try {
      const file = unwrap(await window.api.importFile({ category, filePath }))
      set(({ importStatus }) => ({
        importStatus: importStatus && { ...importStatus, [category]: file },
        schedule: null,
        lastResult: null,
        progress: { phase: 'idle', percent: null, message: '' },
      }))
      if (get().importStatus === null) await get().refreshImportStatus()
    } finally {
      set({ importing: false })
    }
  },
  removeFile: async (category) => {
    if (get().running || get().importing) return
    set({ importing: true })
    try {
      const importStatus = unwrap(await window.api.removeFile(category))
      set({
        importStatus,
        schedule: null,
        lastResult: null,
        progress: { phase: 'idle', percent: null, message: '' },
      })
    } finally {
      set({ importing: false })
    }
  },
  setPeriod: (daysCount, slotsPerDay) => {
    if (
      Number.isInteger(daysCount) &&
      daysCount > 0 &&
      daysCount <= config.relaxation.maxDaysCount &&
      Number.isInteger(slotsPerDay) &&
      slotsPerDay > 0 &&
      slotsPerDay <= config.relaxation.maxSlotsPerDay
    ) {
      set({ daysCount, slotsPerDay })
    }
  },
  runScheduler: async () => {
    const { running, daysCount, slotsPerDay, pushToast } = get()
    if (running || get().importing) return

    set({
      running: true,
      lastResult: null,
      schedule: null,
      progress: { phase: 'preparing', percent: null, message: '' },
    })
    let unsubscribe: (() => void) | undefined
    try {
      unsubscribe = window.api.onSchedulerProgress((progress) => set({ progress }))
      const result = await window.api.runScheduler({ daysCount, slotsPerDay })
      if (!result.ok) {
        const cancelled = result.error.code === 'CANCELLED'
        set({
          progress: {
            phase: cancelled ? 'cancelled' : 'failed',
            percent: null,
            message: result.error.message,
          },
        })
        pushToast(cancelled ? 'info' : 'error', result.error.message)
        return
      }

      const { data } = result
      const message = data.success ? get().progress.message : (data.errorMessage ?? '')
      set({
        lastResult: data,
        schedule: data.success ? data.schedule : null,
        progress: { phase: data.success ? 'completed' : 'failed', percent: 100, message },
      })
      if (message)
        pushToast(
          data.success ? (data.relaxationsApplied.length ? 'warning' : 'success') : 'error',
          message,
        )
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      set({ progress: { phase: 'failed', percent: null, message } })
      pushToast('error', message)
    } finally {
      unsubscribe?.()
      set({ running: false })
    }
  },
  cancelScheduler: async () => {
    try {
      unwrap(await window.api.cancelScheduler())
    } catch (error) {
      get().pushToast('error', error instanceof Error ? error.message : String(error))
    }
  },
  pushToast: (kind, text) => {
    const id = ++nextToastId
    set(({ toasts }) => ({ toasts: [...toasts, { id, kind, text }] }))
    if (kind !== 'error') window.setTimeout(() => get().dismissToast(id), 5000)
  },
  dismissToast: (id) =>
    set(({ toasts }) => ({ toasts: toasts.filter((toast) => toast.id !== id) })),
}))
