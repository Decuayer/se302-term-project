/**
 * @file preload.ts
 * @module main
 *
 * Responsibility: Secure bridge between the renderer and the main process. Exposes
 * the typed `window.api` object via contextBridge; the renderer gets no direct
 * access to Node.js or Electron APIs (contextIsolation on, nodeIntegration off,
 * sandbox on). Only the fixed functions below are exposed: never ipcRenderer itself,
 * a generic send/invoke, or an IpcRendererEvent.
 *
 * Runs in a sandboxed renderer, so it may only import `electron`; everything else is
 * bundled into this file by webpack.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 * References: architecture.png (Preload Script / contextBridge), SRS NFR-02
 */
import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { IpcRendererEvent } from 'electron'
import type {
  ElectronApi,
  IpcEventChannel,
  IpcEventContract,
  IpcInvokeChannel,
  IpcInvokeContract,
  Unsubscribe,
} from '../shared/ipcTypes'
import { IPC_CHANNELS } from './ipc/channels'

/** Typed ipcRenderer.invoke for one channel of the contract. */
function invoke<C extends IpcInvokeChannel>(
  channel: C,
  ...args: IpcInvokeContract[C]['args']
): Promise<IpcInvokeContract[C]['result']> {
  return ipcRenderer.invoke(channel, ...args) as Promise<IpcInvokeContract[C]['result']>
}

/**
 * Subscribes to one event channel. The callback receives only the payload (never the
 * IpcRendererEvent), and the returned function removes exactly this listener.
 */
function subscribe<C extends IpcEventChannel>(
  channel: C,
  callback: (payload: IpcEventContract[C]) => void,
): Unsubscribe {
  const listener = (_event: IpcRendererEvent, payload: IpcEventContract[C]) => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

export const api: ElectronApi = {
  importFile: (request) => invoke(IPC_CHANNELS.importFile, request),
  removeFile: (category) => invoke(IPC_CHANNELS.removeFile, category),
  getImportStatus: () => invoke(IPC_CHANNELS.getImportStatus),
  getDataset: () => invoke(IPC_CHANNELS.getDataset),
  mutateDataset: (mutation) => invoke(IPC_CHANNELS.mutateDataset, mutation),
  exportDataset: () => invoke(IPC_CHANNELS.exportDataset),
  getSettings: () => invoke(IPC_CHANNELS.getSettings),
  saveSettings: (settings) => invoke(IPC_CHANNELS.saveSettings, settings),
  resetSettings: () => invoke(IPC_CHANNELS.resetSettings),
  runScheduler: (request) => invoke(IPC_CHANNELS.schedulerRun, request),
  cancelScheduler: () => invoke(IPC_CHANNELS.schedulerCancel),
  onSchedulerProgress: (callback) => subscribe(IPC_CHANNELS.schedulerProgress, callback),
  exportSchedule: (format) => invoke(IPC_CHANNELS.exportSchedule, format),
  exportDetailed: (request) => invoke(IPC_CHANNELS.exportDetailed, request),
  onMenuCommand: (callback) => subscribe(IPC_CHANNELS.menuCommand, callback),
  // The renderer passes a DOM File; webUtils throws for anything else.
  getPathForFile: (file) =>
    webUtils.getPathForFile(file as Parameters<typeof webUtils.getPathForFile>[0]),
}

contextBridge.exposeInMainWorld('api', api)
