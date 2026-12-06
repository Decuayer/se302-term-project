/**
 * @file importHandlers.ts
 * @module main/ipc
 *
 * Responsibility: IPC handlers for selecting, replacing and removing input files.
 * Delegates parsing and validation to the DataStore. Requests are validated and
 * failures are returned as IpcResult errors, never thrown to the renderer (NFR-03).
 *
 * Owner: Demir Cücü (IPC wiring, D1-3); Mehmet Çağan Karataş (validation behavior, D2-4)
 * References: architecture.png ("File Dropped (CSV Path)"), SRS FR-05, FR-06, FR-07
 */
import type { IpcMainInvokeEvent } from 'electron'
import type { DataStore } from '../../core/store/DataStore'
import type {
  ImportFileRequest,
  ImportFileState,
  ImportStatusMap,
  InputCategory,
  IpcResult,
} from '../../shared/ipcTypes'
import { IPC_CHANNELS } from './channels'
import { handleInvoke, ok } from './invoke'
import { parseCategoryArgs, parseImportFileArgs, parseNoArgs } from './validators'

export function registerImportHandlers(dataStore: DataStore): void {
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
}

/** The request is already validated (known category, absolute path of bounded length). */
async function handleImportFile(
  dataStore: DataStore,
  event: IpcMainInvokeEvent,
  request: ImportFileRequest,
): Promise<IpcResult<ImportFileState>> {
  return ok(dataStore.importFile(request.category, request.filePath))
}

async function handleRemoveFile(
  dataStore: DataStore,
  event: IpcMainInvokeEvent,
  category: InputCategory,
): Promise<IpcResult<ImportStatusMap>> {
  dataStore.removeFile(category)
  return ok(dataStore.getStatus())
}

async function handleGetImportStatus(dataStore: DataStore): Promise<IpcResult<ImportStatusMap>> {
  return ok(dataStore.getStatus())
}
