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
import { writeFileSync } from 'node:fs'
import { BrowserWindow, dialog, type IpcMainInvokeEvent } from 'electron'
import type { AppSettings } from '../../core/config/settings'
import type { ExportService } from '../../core/export/ExportService'
import type { Schedule } from '../../core/models/Schedule'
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
  // IPC wiring (D1-3): sender check, format validation and IpcResult wrapping.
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

function defaultBaseName(request: DetailedExportRequest): string {
  const safeTarget = request.targetId?.replace(/[^a-zA-Z0-9_-]/g, '_')
  switch (request.scope) {
    case 'full':
      return 'exam-schedule'
    case 'courses':
      return 'courses-schedule'
    case 'course':
      return `course-${safeTarget ?? 'detail'}`
    case 'classrooms':
      return 'classrooms-schedule'
    case 'classroom':
      return `classroom-${safeTarget ?? 'detail'}`
    case 'students':
      return 'students-schedule'
    case 'student':
      return `student-${safeTarget ?? 'schedule'}`
    case 'daily':
      return request.dayIndex !== undefined
        ? `daily-schedule-day-${request.dayIndex + 1}`
        : 'daily-schedule'
    case 'rosters':
      return 'classroom-attendance-rosters'
  }
}

async function renderHtmlToPdf(html: string, outputPath: string): Promise<void> {
  const hidden = new BrowserWindow({
    show: false,
    width: 1120,
    height: 800,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  try {
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
    await hidden.loadURL(dataUrl)
    const pdfBuffer = await hidden.webContents.printToPDF({
      printBackground: true,
      landscape: false,
      pageSize: 'A4',
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
    })
    writeFileSync(outputPath, pdfBuffer)
  } finally {
    if (!hidden.isDestroyed()) hidden.destroy()
  }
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

  const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined
  const baseName = defaultBaseName(request)
  const scopedOptions = {
    scope: request.scope,
    targetId: request.targetId,
    dayIndex: request.dayIndex,
    language: request.language ?? 'en',
    classrooms: context.getClassrooms?.(),
    studentIds: context.getStudentIds?.(),
    settings: context.getSettings?.(),
  }

  if (request.format === 'csv') {
    const tables = exportService.buildScopedTables(schedule, scopedOptions)
    if (tables.length === 1) {
      const dialogOptions = {
        title: 'Export CSV',
        defaultPath: `${baseName}.csv`,
        filters: [{ name: 'CSV Files', extensions: ['csv'] }],
      }
      const chosen = owner
        ? await dialog.showSaveDialog(owner, dialogOptions)
        : await dialog.showSaveDialog(dialogOptions)
      if (chosen.canceled || !chosen.filePath) return ok({ saved: false, filePath: null })
      await exportService.exportDetailedCsv(schedule, chosen.filePath, scopedOptions)
      return ok({ saved: true, filePath: chosen.filePath })
    }
    const openOptions = {
      title: 'Select folder for CSV export files',
      properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[],
    }
    const chosen = owner
      ? await dialog.showOpenDialog(owner, openOptions)
      : await dialog.showOpenDialog(openOptions)
    if (chosen.canceled || chosen.filePaths.length === 0) {
      return ok({ saved: false, filePath: null })
    }
    const dir = chosen.filePaths[0]
    await exportService.exportDetailedCsv(schedule, dir, scopedOptions)
    return ok({ saved: true, filePath: dir })
  }

  if (request.format === 'xlsx') {
    const dialogOptions = {
      title: 'Export Excel Workbook',
      defaultPath: `${baseName}.xlsx`,
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }],
    }
    const chosen = owner
      ? await dialog.showSaveDialog(owner, dialogOptions)
      : await dialog.showSaveDialog(dialogOptions)
    if (chosen.canceled || !chosen.filePath) return ok({ saved: false, filePath: null })
    await exportService.exportDetailedExcel(schedule, chosen.filePath, scopedOptions)
    return ok({ saved: true, filePath: chosen.filePath })
  }

  // PDF export via hidden BrowserWindow + printToPDF (D2-6)
  const pdfDialogOptions = {
    title: 'Export PDF Report',
    defaultPath: `${baseName}.pdf`,
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
  }
  const chosen = owner
    ? await dialog.showSaveDialog(owner, pdfDialogOptions)
    : await dialog.showSaveDialog(pdfDialogOptions)
  if (chosen.canceled || !chosen.filePath) return ok({ saved: false, filePath: null })
  const html = exportService.buildDetailedPrintableHtml(schedule, scopedOptions)
  await renderHtmlToPdf(html, chosen.filePath)
  return ok({ saved: true, filePath: chosen.filePath })
}
