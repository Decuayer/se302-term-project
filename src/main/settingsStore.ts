/**
 * @file settingsStore.ts
 * @module main
 *
 * Responsibility: Persists user-configured algorithm and system settings as JSON
 * inside Electron's userData directory (or a custom file path in unit tests).
 * Falls back gracefully to official T-0 / D-01..D-10 defaults if missing or unreadable.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  cloneAppSettings,
  DEFAULT_APP_SETTINGS,
  normalizeAppSettings,
  type AppSettings,
} from '../core/config/settings'

export class SettingsStore {
  private current: AppSettings

  constructor(private readonly filePath?: string) {
    this.current = this.loadFromDisk()
  }

  get(): AppSettings {
    return cloneAppSettings(this.current)
  }

  save(raw: unknown): AppSettings {
    const normalized = normalizeAppSettings(raw)
    this.current = normalized
    this.writeToDisk(normalized)
    return cloneAppSettings(this.current)
  }

  reset(): AppSettings {
    this.current = cloneAppSettings(DEFAULT_APP_SETTINGS)
    this.writeToDisk(this.current)
    return cloneAppSettings(this.current)
  }

  private loadFromDisk(): AppSettings {
    if (!this.filePath || !existsSync(this.filePath)) {
      return cloneAppSettings(DEFAULT_APP_SETTINGS)
    }
    try {
      const content = readFileSync(this.filePath, 'utf8')
      return normalizeAppSettings(JSON.parse(content))
    } catch {
      return cloneAppSettings(DEFAULT_APP_SETTINGS)
    }
  }

  private writeToDisk(settings: AppSettings): void {
    if (!this.filePath) return
    try {
      mkdirSync(path.dirname(this.filePath), { recursive: true })
      writeFileSync(this.filePath, `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
    } catch {
      // Keep the updated settings in memory even if disk persistence fails.
    }
  }
}
