/**
 * @file exportHandlers.ts
 * @module main/ipc
 *
 * Responsibility: IPC handlers that save the last generated schedule (full or scoped:
 * courses, classrooms, students, daily matrix, proctor rosters) as CSV, Excel (.xlsx),
 * or PDF. Shows the native save/folder dialog and delegates content generation to
 * ExportService; PDF uses a hidden BrowserWindow and webContents.printToPDF.
 *
 * Owner: Mehmet Çağan Karataş (Data Parsing & I/O) - D2-5, D2-6
 * Collaborator: Demir Cücü (IPC wiring, D1-3)
 * References: SRS FR-10..FR-13 (exported views)
 */
import type { IpcMainInvokeEvent } from 'electron'
import type { AppSettings } from '../../core/config/settings'
import type { ExportService } from '../../core/export/ExportService'
import type { Schedule } from '../../core/models/Schedule'
import { NotImplementedError } from '../../shared/errors'
import type {
  ClassroomDto,
  DetailedExportRequest,
  ExportResult,
  IpcResult,
} from '../../shared/ipcTypes'
import { IPC_CHANNELS } from './channels'
import { fail, handleInvoke } from './invoke'
import { parseDetailedExportArgs, parseExportArgs } from './validators'

export interface ExportHandlerContext {
  getClassrooms?: () => ClassroomDto[]
  getStudentIds?: () => string[]
  getSettings?: () => AppSettings
}

export function registerExportHandlers(
  exportService: ExportService,
  getLastSchedule: () => Schedule | null,
  context: ExportHandlerContext = {},
): void {
  // IPC wiring (D1-3): sender check, format/scope validation and IpcResult wrapping.
  handleInvoke(IPC_CHANNELS.exportSchedule, {
    parse: parseExportArgs,
    run: (event, format) =>
      handleExportDetailed(exportService, getLastSchedule, context, event, {
        format,
        scope: 'full',
      }),
  })
  handleInvoke(IPC_CHANNELS.exportDetailed, {
    parse: parseDetailedExportArgs,
    run: (event, request) =>
      handleExportDetailed(exportService, getLastSchedule, context, event, request),
  })
}

async function handleExportDetailed(
  exportService: ExportService,
  getLastSchedule: () => Schedule | null,
  context: ExportHandlerContext,
  event: IpcMainInvokeEvent,
  request: DetailedExportRequest,
): Promise<IpcResult<ExportResult>> {
  const schedule = getLastSchedule()
  if (!schedule) {
    return fail('NOT_READY', 'Generate a schedule before exporting.')
  }

  void exportService
  void context
  void event

  // TODO [D2-5 | Mehmet Çağan Karataş]:
  //   1. Build DetailedExportOptions from `request` and `context` (`getClassrooms?.()`,
  //      `getStudentIds?.()`, `getSettings?.()`).
  //   2. For 'csv': use `dialog.showSaveDialog` (single-table scope) or `dialog.showOpenDialog`
  //      with `openDirectory` (multi-table scope), call `exportService.exportDetailedCsv(...)`,
  //      and return `ok({ saved: true, filePath })` (or `ok({ saved: false })` on cancel).
  //   3. For 'xlsx': use `dialog.showSaveDialog` with `.xlsx` filter, call
  //      `exportService.exportDetailedExcel(...)`, and return `ok({ saved: true, filePath })`.
  //
  // TODO [D2-6 | Mehmet Çağan Karataş]:
  //   For 'pdf': use `dialog.showSaveDialog` with `.pdf` filter, generate HTML via
  //   `exportService.buildScopedPrintableHtml(...)`, load it in a hidden sandboxed
  //   `BrowserWindow`, write `webContents.printToPDF({ printBackground: true, pageSize: 'A4' })`
  //   to the chosen path, destroy the hidden window in `finally`, and return `ok({ saved: true, filePath })`.
  throw new NotImplementedError(request.format === 'pdf' ? 'D2-6' : 'D2-5')
}
