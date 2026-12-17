/**
 * @file index.ts
 * @module main/ipc
 *
 * Responsibility: Registers every IPC handler exactly once at application start-up.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 */
import type { ExportService } from '../../core/export/ExportService'
import type { Schedule } from '../../core/models/Schedule'
import type { DataStore } from '../../core/store/DataStore'
import type { ScheduleDto } from '../../shared/ipcTypes'
import { SettingsStore } from '../settingsStore'
import type { SchedulerWorkerManager } from '../workers/workerManager'
import { registerExportHandlers } from './exportHandlers'
import { registerImportHandlers } from './importHandlers'
import { registerSchedulerHandlers } from './schedulerHandlers'
import { registerSettingsHandlers } from './settingsHandlers'

export interface IpcDependencies {
  dataStore: DataStore
  workerManager: SchedulerWorkerManager
  exportService: ExportService
  settingsStore?: SettingsStore
  getLastSchedule: () => Schedule | null
  /** Called with every successfully generated schedule (kept for export). */
  onScheduleGenerated: (schedule: ScheduleDto) => void
  /** Called when datasets are mutated after import so stale cached schedules are cleared. */
  onDatasetMutated?: () => void
}

let registered = false

/** Registers all handlers. Safe to call again (e.g. when a window is recreated): later calls do nothing. */
export function registerIpcHandlers(dependencies: IpcDependencies): void {
  if (registered) return
  registered = true
  const settingsStore = dependencies.settingsStore ?? new SettingsStore()
  registerImportHandlers(dependencies.dataStore, dependencies.onDatasetMutated)
  registerSettingsHandlers(settingsStore)
  registerSchedulerHandlers(
    dependencies.dataStore,
    dependencies.workerManager,
    dependencies.onScheduleGenerated,
    () => settingsStore.get(),
  )
  registerExportHandlers(dependencies.exportService, dependencies.getLastSchedule, {
    getClassrooms: () =>
      dependencies.dataStore.getClassrooms().map((room) => ({
        classroomId: room.classroomId,
        capacity: room.capacity,
      })),
    getStudentIds: () => dependencies.dataStore.getStudents().map((student) => student.studentId),
    getSettings: () => settingsStore.get(),
  })
}
