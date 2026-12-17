/**
 * @file importHandlers.ts
 * @module main/ipc
 *
 * Responsibility: IPC handlers for selecting, replacing and removing input files,
 * inspecting and mutating imported datasets in memory, and exporting edited CSVs.
 * Delegates parsing and validation to the DataStore. Requests are validated and
 * failures are returned as IpcResult errors, never thrown to the renderer (NFR-03).
 *
 * Owner: Demir Cücü (IPC wiring, D1-3); Mehmet Çağan Karataş (validation behavior, D2-4)
 * References: architecture.png ("File Dropped (CSV Path)"), SRS FR-05, FR-06, FR-07
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { BrowserWindow, dialog, type IpcMainInvokeEvent } from 'electron'
import type { DataStore } from '../../core/store/DataStore'
import type {
  DatasetMutation,
  DatasetSnapshotDto,
  DatasetUpdateResponse,
  ExportResult,
  ImportFileRequest,
  ImportFileState,
  ImportStatusMap,
  InputCategory,
  IpcResult,
} from '../../shared/ipcTypes'
import { IPC_CHANNELS } from './channels'
import { fail, handleInvoke, ok } from './invoke'
import {
  parseCategoryArgs,
  parseDatasetMutationArgs,
  parseImportFileArgs,
  parseNoArgs,
} from './validators'

export function registerImportHandlers(
  dataStore: DataStore,
  onDatasetMutated: () => void = () => {},
): void {
  handleInvoke(IPC_CHANNELS.importFile, {
    parse: parseImportFileArgs,
    run: (event, request) => handleImportFile(dataStore, event, request),
  })
  handleInvoke(IPC_CHANNELS.removeFile, {
    parse: parseCategoryArgs,
    run: (event, category) => handleRemoveFile(dataStore, event, category),
  })
  handleInvoke(IPC_CHANNELS.getImportStatus, {
    parse: parseNoArgs,
    run: () => handleGetImportStatus(dataStore),
  })
  handleInvoke(IPC_CHANNELS.getDataset, {
    parse: parseNoArgs,
    run: () => handleGetDataset(dataStore),
  })
  handleInvoke(IPC_CHANNELS.mutateDataset, {
    parse: parseDatasetMutationArgs,
    run: (_event, mutation) => handleMutateDataset(dataStore, mutation, onDatasetMutated),
  })
  handleInvoke(IPC_CHANNELS.exportDataset, {
    parse: parseNoArgs,
    run: (event) => handleExportDataset(dataStore, event),
  })
}

/** The request is already validated (known category, absolute path of bounded length). */
async function handleImportFile(
  dataStore: DataStore,
  _event: IpcMainInvokeEvent,
  request: ImportFileRequest,
): Promise<IpcResult<ImportFileState>> {
  return ok(dataStore.importFile(request.category, request.filePath))
}

async function handleRemoveFile(
  dataStore: DataStore,
  _event: IpcMainInvokeEvent,
  category: InputCategory,
): Promise<IpcResult<ImportStatusMap>> {
  dataStore.removeFile(category)
  return ok(dataStore.getStatus())
}

async function handleGetImportStatus(dataStore: DataStore): Promise<IpcResult<ImportStatusMap>> {
  return ok(dataStore.getStatus())
}

async function handleGetDataset(dataStore: DataStore): Promise<IpcResult<DatasetSnapshotDto>> {
  return ok(dataStore.getDatasetSnapshot())
}

async function handleMutateDataset(
  dataStore: DataStore,
  mutation: DatasetMutation,
  onDatasetMutated: () => void,
): Promise<IpcResult<DatasetUpdateResponse>> {
  try {
    const response = dataStore.mutateDataset(mutation)
    onDatasetMutated()
    return ok(response)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The dataset could not be updated.'
    return fail('INVALID_INPUT', message)
  }
}

async function handleExportDataset(
  dataStore: DataStore,
  event: IpcMainInvokeEvent,
): Promise<IpcResult<ExportResult>> {
  const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined
  const selection = owner
    ? await dialog.showOpenDialog(owner, {
        title: 'Select folder to save edited CSV datasets',
        properties: ['openDirectory', 'createDirectory'],
      })
    : await dialog.showOpenDialog({
        title: 'Select folder to save edited CSV datasets',
        properties: ['openDirectory', 'createDirectory'],
      })
  if (selection.canceled || selection.filePaths.length === 0) {
    return ok({ saved: false, filePath: null })
  }
  const outputDir = selection.filePaths[0]
  mkdirSync(outputDir, { recursive: true })
  const files = dataStore.serializeToCsvFiles()
  for (const { fileName, content } of Object.values(files)) {
    writeFileSync(path.join(outputDir, fileName), content, 'utf8')
  }
  return ok({ saved: true, filePath: outputDir })
}
