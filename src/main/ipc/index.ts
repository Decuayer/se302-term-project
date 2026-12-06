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
import type { SchedulerWorkerManager } from '../workers/workerManager'
import { registerExportHandlers } from './exportHandlers'
import { registerImportHandlers } from './importHandlers'
import { registerSchedulerHandlers } from './schedulerHandlers'

export interface IpcDependencies {
  dataStore: DataStore
  workerManager: SchedulerWorkerManager
  exportService: ExportService
  getLastSchedule: () => Schedule | null
  /** Called with every successfully generated schedule (kept for export). */
  onScheduleGenerated: (schedule: ScheduleDto) => void
}

let registered = false

/** Registers all handlers. Safe to call again (e.g. when a window is recreated): later calls do nothing. */
export function registerIpcHandlers(dependencies: IpcDependencies): void {
  if (registered) return
  registered = true
  registerImportHandlers(dependencies.dataStore)
  registerSchedulerHandlers(
    dependencies.dataStore,
    dependencies.workerManager,
    dependencies.onScheduleGenerated,
  )
  registerExportHandlers(dependencies.exportService, dependencies.getLastSchedule)
}
