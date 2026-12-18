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
import {
  BrowserWindow,
  dialog,
  type IpcMainInvokeEvent,
  type OpenDialogOptions,
  type SaveDialogOptions,
} from 'electron'
import type { AppSettings } from '../../core/config/settings'
import type { DetailedExportOptions, ExportService } from '../../core/export/ExportService'
import type { Schedule } from '../../core/models/Schedule'
import { NotImplementedError } from '../../shared/errors'
import type {
  ClassroomDto,
  DetailedExportRequest,
  ExportResult,
  IpcResult,
} from '../../shared/ipcTypes'
import { IPC_CHANNELS } from './channels'
import { fail, handleInvoke, ok } from './invoke'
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

  if (request.format === 'pdf') {
    // TODO [D2-6 | Mehmet Çağan Karataş]:
    //   For 'pdf': use `dialog.showSaveDialog` with `.pdf` filter, generate HTML via
    //   `exportService.buildScopedPrintableHtml(...)`, load it in a hidden sandboxed
    //   `BrowserWindow`, write `webContents.printToPDF({ printBackground: true, pageSize: 'A4' })`
    //   to the chosen path, destroy the hidden window in `finally`, and return `ok({ saved: true, filePath })`.
    throw new NotImplementedError('D2-6')
  }

  const options: DetailedExportOptions = {
    scope: request.scope,
    targetId: request.targetId,
    dayIndex: request.dayIndex,
    language: request.language,
    classrooms: context.getClassrooms?.(),
    studentIds: context.getStudentIds?.(),
    settings: context.getSettings?.(),
  }
  const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined
  const baseName = ['exam-schedule', request.scope, request.targetId]
    .filter(Boolean)
    .join('-')
    .replace(/[^\w-]+/g, '_')

  if (request.format === 'xlsx') {
    const filePath = await askSavePath(owner, `${baseName}.xlsx`, 'Excel workbook', 'xlsx')
    if (!filePath) return ok({ saved: false, filePath: null })
    await exportService.exportDetailedExcel(schedule, filePath, options)
    return ok({ saved: true, filePath })
  }

  // one table: one .csv file, several tables: a folder
  if (exportService.buildScopedTables(schedule, options).length === 1) {
    const filePath = await askSavePath(owner, `${baseName}.csv`, 'CSV file', 'csv')
    if (!filePath) return ok({ saved: false, filePath: null })
    await exportService.exportDetailedCsv(schedule, filePath, options)
    return ok({ saved: true, filePath })
  }
  const dialogOptions: OpenDialogOptions = {
    title: 'Select a folder for the CSV files',
    properties: ['openDirectory', 'createDirectory'],
  }
  const selection = owner
    ? await dialog.showOpenDialog(owner, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions)
  if (selection.canceled || selection.filePaths.length === 0) {
    return ok({ saved: false, filePath: null })
  }
  const dir = selection.filePaths[0]
  await exportService.exportDetailedCsv(schedule, dir, options)
  return ok({ saved: true, filePath: dir })
}

async function askSavePath(
  owner: BrowserWindow | undefined,
  defaultPath: string,
  filterName: string,
  extension: string,
): Promise<string | null> {
  const dialogOptions: SaveDialogOptions = {
    defaultPath,
    filters: [{ name: filterName, extensions: [extension] }],
  }
  const result = owner
    ? await dialog.showSaveDialog(owner, dialogOptions)
    : await dialog.showSaveDialog(dialogOptions)
  return result.canceled || !result.filePath ? null : result.filePath
}
