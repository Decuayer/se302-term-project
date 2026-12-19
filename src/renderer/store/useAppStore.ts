import { examDates, type ExamPeriod } from '../../core/config/examPeriod'
/**
 * @file useAppStore.ts
 * @module renderer/store
 *
 * Responsibility: Global UI state shared by all screens: import status of the four
 * input files, editable dataset snapshot, persisted algorithm & system settings,
 * scheduling parameters and status, the last schedule, export status, and toast queue.
 * All data comes from the main process through `window.api`.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 * Consumers: every page under src/renderer/pages
 * References: SRS FR-06..FR-13, Sec. 6
 */
import { create } from 'zustand'
import { DEFAULT_SCHEDULER_CONFIG } from '../../core/config/defaults'
import { cloneAppSettings, DEFAULT_APP_SETTINGS } from '../../core/config/settings'
import type {
  AppSettingsDto,
  DatasetMutation,
  DatasetSnapshotDto,
  DetailedExportRequest,
  ExportResult,
  ImportStatusMap,
  InputCategory,
  IpcErrorCode,
  IpcResult,
  ScheduleDto,
  SchedulerProgress,
  SchedulerRunResponse,
} from '../../shared/ipcTypes'

/** A scheduling outcome that the toast area words in the current UI language. */
export type ToastNotice =
  { key: 'scheduleGenerated' } | { key: 'periodAdjusted'; daysCount: number; slotsPerDay: number }

export interface ToastMessage {
  id: number
  kind: 'success' | 'error' | 'warning' | 'info'
  /** Plain text, e.g. an IpcError message; replaced by `notice` when one is given. */
  text: string
  notice?: ToastNotice
  errorCode?: IpcErrorCode
  hasConflictReport?: boolean
}

export interface AppState {
  importStatus: ImportStatusMap | null
  dataset: DatasetSnapshotDto | null
  settings: AppSettingsDto
  settingsLoaded: boolean
  daysCount: number
  slotsPerDay: number
  progress: SchedulerProgress
  running: boolean
  importing: boolean
  exporting: boolean
  lastResult: SchedulerRunResponse | null
  stale: boolean
  schedule: ScheduleDto | null
  toasts: ToastMessage[]

  refreshImportStatus(): Promise<IpcResult<ImportStatusMap>>
  loadDataset(): Promise<IpcResult<DatasetSnapshotDto> | null>
  mutateDataset(
    mutation: DatasetMutation,
  ): Promise<IpcResult<{ status: ImportStatusMap; dataset: DatasetSnapshotDto }>>
  exportDataset(): Promise<IpcResult<ExportResult>>
  loadSettings(): Promise<AppSettingsDto>
  saveSettings(settings: AppSettingsDto): Promise<IpcResult<AppSettingsDto>>
  resetSettings(): Promise<IpcResult<AppSettingsDto>>
  importFile(category: InputCategory, filePath: string): Promise<void>
  removeFile(category: InputCategory): Promise<void>
  setPeriod(daysCount: number, slotsPerDay: number): void
  draftPeriod: ExamPeriod | null
  runScheduler(period?: ExamPeriod): Promise<void>
  cancelScheduler(): Promise<void>
  dismissProgress(): void
  exportDetailed(request: DetailedExportRequest): Promise<IpcResult<ExportResult>>
  pushToast(
    kind: ToastMessage['kind'],
    text: string,
    notice?: ToastNotice,
    meta?: Pick<ToastMessage, 'errorCode' | 'hasConflictReport'>,
  ): void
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
  dataset: null,
  settings: cloneAppSettings(DEFAULT_APP_SETTINGS),
  settingsLoaded: false,
  daysCount: config.daysCount,
  slotsPerDay: config.slotsPerDay,
  progress: { phase: 'idle', percent: null, message: '' },
  running: false,
  importing: false,
  exporting: false,
  lastResult: null,
  stale: false,
  schedule: null,
  toasts: [],

  refreshImportStatus: async () => {
    const result = await window.api.getImportStatus()
    if (result.ok) set({ importStatus: result.data })
    return result
  },
  loadDataset: async () => {
    if (!window.api?.getDataset) return null
    const result = await window.api.getDataset()
    if (result.ok) set({ dataset: result.data })
    return result
  },
  mutateDataset: async (mutation) => {
    if (!window.api?.mutateDataset) {
      return {
        ok: false,
        error: { code: 'NOT_READY', message: 'Dataset editing requires the desktop app.' },
      }
    }
    const result = await window.api.mutateDataset(mutation)
    if (result.ok) {
      set({
        importStatus: result.data.status,
        dataset: result.data.dataset,
        schedule: null,
        stale: get().stale || Boolean(get().schedule),
        lastResult: null,
        progress: { phase: 'idle', percent: null, message: '' },
      })
    }
    return result
  },
  exportDataset: async () => {
    if (!window.api?.exportDataset) {
      return {
        ok: false,
        error: { code: 'NOT_READY', message: 'Exporting datasets requires the desktop app.' },
      }
    }
    set({ exporting: true })
    try {
      return await window.api.exportDataset()
    } finally {
      set({ exporting: false })
    }
  },
  loadSettings: async () => {
    if (!window.api?.getSettings) {
      set({ settingsLoaded: true })
      return get().settings
    }
    try {
      const result = await window.api.getSettings()
      if (result.ok) {
        const s = result.data
        set({
          settings: s,
          settingsLoaded: true,
          daysCount: s.period.defaultDaysCount,
          slotsPerDay: s.period.defaultSlotsPerDay,
        })
        return s
      }
    } catch {
      // Keep defaults when IPC is unavailable (e.g. demo/web mode)
    }
    set({ settingsLoaded: true })
    return get().settings
  },
  saveSettings: async (next) => {
    const result = window.api?.saveSettings
      ? await window.api.saveSettings(next)
      : { ok: true as const, data: next }
    if (result.ok) {
      const saved = result.data
      set(({ draftPeriod, slotsPerDay }) => ({
        settings: saved,
        daysCount: saved.period.defaultDaysCount,
        slotsPerDay: draftPeriod
          ? Math.min(
              slotsPerDay,
              Math.max(config.relaxation.maxSlotsPerDay, saved.relaxation.maxSlotsPerDay),
            )
          : saved.period.defaultSlotsPerDay,
      }))
    }
    return result
  },
  resetSettings: async () => {
    if (!window.api?.resetSettings) {
      const defaults = cloneAppSettings(DEFAULT_APP_SETTINGS)
      set({
        settings: defaults,
        daysCount: defaults.period.defaultDaysCount,
        slotsPerDay: defaults.period.defaultSlotsPerDay,
      })
      return { ok: true, data: defaults }
    }
    const result = await window.api.resetSettings()
    if (result.ok) {
      const saved = result.data
      set({
        settings: saved,
        daysCount: saved.period.defaultDaysCount,
        slotsPerDay: saved.period.defaultSlotsPerDay,
      })
    }
    return result
  },
  importFile: async (category, filePath) => {
    if (get().running || get().importing) return
    set({ importing: true })
    try {
      const file = unwrap(await window.api.importFile({ category, filePath }))
      set(({ importStatus }) => {
        const missing = (cat: InputCategory) => ({
          category: cat,
          status: 'missing' as const,
          filePath: null,
          recordCount: 0,
          issues: [],
        })
        const base: ImportStatusMap = importStatus ?? {
          students: missing('students'),
          courses: missing('courses'),
          classrooms: missing('classrooms'),
          attendance: missing('attendance'),
        }
        return {
          importStatus: { ...base, [category]: file },
          schedule: null,
          stale: get().stale || Boolean(get().schedule),
          lastResult: null,
          progress: { phase: 'idle', percent: null, message: '' },
        }
      })
      // other cards can change too (cross-file checks)
      await get().refreshImportStatus()
      await get().loadDataset()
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
        stale: get().stale || Boolean(get().schedule),
        lastResult: null,
        progress: { phase: 'idle', percent: null, message: '' },
      })
      await get().loadDataset()
    } finally {
      set({ importing: false })
    }
  },
  setPeriod: (daysCount, slotsPerDay) => {
    const settings = get().settings
    const maxDays = Math.max(config.relaxation.maxDaysCount, settings.relaxation.maxDaysCount)
    const maxSlots = Math.max(config.relaxation.maxSlotsPerDay, settings.relaxation.maxSlotsPerDay)
    if (
      Number.isInteger(daysCount) &&
      daysCount > 0 &&
      daysCount <= maxDays &&
      Number.isInteger(slotsPerDay) &&
      slotsPerDay > 0 &&
      slotsPerDay <= maxSlots
    ) {
      set({ daysCount, slotsPerDay })
    }
  },
  draftPeriod: null,
  runScheduler: async (period) => {
    const { running, daysCount, slotsPerDay, pushToast } = get()
    const count = period ? examDates(period).length : daysCount
    if (running || get().importing) return

    // Clear stale error/warning toasts from previous scheduling runs before starting anew.
    set(({ toasts }) => ({
      running: true,
      lastResult: null,
      schedule: null,
      progress: { phase: 'preparing', percent: null, message: '' },
      toasts: toasts.filter((t) => t.kind !== 'error' && t.kind !== 'warning'),
    }))
    let unsubscribe: (() => void) | undefined
    try {
      unsubscribe = window.api.onSchedulerProgress((progress) => set({ progress }))
      const result = await window.api.runScheduler({
        daysCount: count,
        slotsPerDay,
        ...(period && { period }),
      })
      if (!result.ok) {
        const cancelled = result.error.code === 'CANCELLED'
        set({
          progress: {
            phase: cancelled ? 'cancelled' : 'failed',
            percent: null,
            message: result.error.message,
          },
        })
        pushToast(cancelled ? 'info' : 'error', result.error.message, undefined, {
          errorCode: result.error.code,
        })
        return
      }

      const { data } = result
      const message = data.success
        ? get().progress.message
        : (data.errorMessage ?? 'No valid schedule could be generated.')
      set({
        lastResult: data,
        stale: !data.success && get().stale,
        schedule: data.success ? data.schedule : null,
        progress: { phase: data.success ? 'completed' : 'failed', percent: 100, message },
      })
      // Every outcome is notified (FR-09). A relaxed exam period is a warning that names the
      // period actually used, so the user knows the requested one was not enough.
      const adjusted = data.relaxationsApplied.at(-1)
      if (!data.success)
        pushToast('error', message, undefined, {
          hasConflictReport: data.conflictReport !== null,
        })
      else if (adjusted)
        pushToast('warning', 'Schedule generated with an adjusted exam period.', {
          key: 'periodAdjusted',
          daysCount: adjusted.daysCount,
          slotsPerDay: adjusted.slotsPerDay,
        })
      else pushToast('success', 'Schedule generated.', { key: 'scheduleGenerated' })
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
  dismissProgress: () =>
    set(({ running, progress }) =>
      running ? { progress } : { progress: { phase: 'idle', percent: null, message: '' } },
    ),
  exportDetailed: async (request) => {
    if (!window.api?.exportDetailed) {
      const error = {
        code: 'NOT_READY' as const,
        message: 'Export is available in the desktop app.',
      }
      get().pushToast('error', error.message, undefined, { errorCode: error.code })
      return { ok: false, error }
    }
    set({ exporting: true })
    try {
      const result = await window.api.exportDetailed(request)
      if (!result.ok) {
        get().pushToast('error', result.error.message, undefined, { errorCode: result.error.code })
      } else if (result.data.saved && result.data.filePath) {
        get().pushToast('success', `Exported: ${result.data.filePath}`)
      }
      return result
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      get().pushToast('error', message)
      return { ok: false, error: { code: 'INTERNAL_ERROR', message } }
    } finally {
      set({ exporting: false })
    }
  },
  pushToast: (kind, text, notice, meta) => {
    const id = ++nextToastId
    const toast: ToastMessage = {
      id,
      kind,
      text,
      ...(notice ? { notice } : {}),
      ...(meta?.errorCode ? { errorCode: meta.errorCode } : {}),
      ...(meta?.hasConflictReport ? { hasConflictReport: meta.hasConflictReport } : {}),
    }
    set(({ toasts }) => ({
      toasts: [
        ...toasts.filter((t,i) => t.kind === 'error' || i >= toasts.length - 2),
        toast,
      ],
    }))
    if (
      kind !== 'error' &&
      typeof window !== 'undefined' &&
      typeof window.setTimeout === 'function'
    ) {
      window.setTimeout(() => get().dismissToast(id), kind === 'success' ? 4000 : 5000)
    }
  },
  dismissToast: (id) =>
    set(({ toasts }) => ({ toasts: toasts.filter((toast) => toast.id !== id) })),
}))
