/**
 * @file channels.ts
 * @module main/ipc
 *
 * Responsibility: Single source of truth for IPC channel names. Lives under
 * src/main because both the main process and the preload script need the values
 * at runtime (Nextron only bundles src/main for preload). The renderer never uses
 * channel names directly; it calls `window.api` (see src/shared/ipcTypes.ts).
 * Every name is checked against IpcInvokeContract / IpcEventContract in ipcTypes.ts,
 * which types the payloads of each channel.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 * References: architecture.png (ipcRenderer.invoke('scheduler:run'), 'scheduler:progress')
 */
import type { IpcEventChannel, IpcInvokeChannel } from '../../shared/ipcTypes'

export const IPC_CHANNELS = {
  importFile: 'data:import-file',
  removeFile: 'data:remove-file',
  getImportStatus: 'data:get-status',
  getDataset: 'data:get-dataset',
  mutateDataset: 'data:mutate-dataset',
  exportDataset: 'data:export-dataset',
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
  resetSettings: 'settings:reset',
  schedulerRun: 'scheduler:run',
  schedulerProgress: 'scheduler:progress',
  schedulerCancel: 'scheduler:cancel',
  exportSchedule: 'export:schedule',
  exportDetailed: 'export:detailed',
  menuCommand: 'menu:command',
} as const satisfies Record<string, IpcInvokeChannel | IpcEventChannel>

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]
