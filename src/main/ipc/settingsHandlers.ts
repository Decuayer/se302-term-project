/**
 * @file settingsHandlers.ts
 * @module main/ipc
 *
 * Responsibility: IPC handlers for reading, saving, and resetting persisted
 * algorithm and system settings.
 */
import type { SettingsStore } from '../settingsStore'
import { IPC_CHANNELS } from './channels'
import { handleInvoke, ok } from './invoke'
import { parseAppSettingsArgs, parseNoArgs } from './validators'

export function registerSettingsHandlers(settingsStore: SettingsStore): void {
  handleInvoke(IPC_CHANNELS.getSettings, {
    parse: parseNoArgs,
    run: () => ok(settingsStore.get()),
  })
  handleInvoke(IPC_CHANNELS.saveSettings, {
    parse: parseAppSettingsArgs,
    run: (_event, settings) => ok(settingsStore.save(settings)),
  })
  handleInvoke(IPC_CHANNELS.resetSettings, {
    parse: parseNoArgs,
    run: () => ok(settingsStore.reset()),
  })
}
