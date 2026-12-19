/**
 * @file main.ts
 * @module main
 *
 * Responsibility: Electron main-process entry point. Creates the application
 * window, wires the domain services (DataStore, worker manager, ExportService) into
 * the IPC layer and loads the Next.js renderer (dev server in development, static
 * export via the app:// protocol in production).
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-1
 * References: architecture.png (Electron Main Process), SRS NFR-01
 */
import path from 'node:path'
import { app, Menu } from 'electron'
import serve from 'electron-serve'
import { ExportService } from '../core/export/ExportService'
import type { Schedule } from '../core/models/Schedule'
import { DataStore } from '../core/store/DataStore'
import { createWindow } from './helpers/createWindow'
import { registerIpcHandlers } from './ipc'
import { scheduleFromDto } from './ipc/scheduleMapping'
import { setAllowedOrigins, trustWebContents } from './ipc/security'
import { buildApplicationMenu } from './menu'
import { SettingsStore } from './settingsStore'
import { SchedulerWorkerManager } from './workers/workerManager'

const isProd = process.env.NODE_ENV === 'production'
/** Port of the Next.js dev server, passed by Nextron in development. */
const devPort = process.argv[2]
/** electron-serve serves the static export from this origin in production. */
const PRODUCTION_ORIGIN = 'app://-'

// Only the app's own pages may call the main process over IPC (D1-3).
setAllowedOrigins(isProd ? [PRODUCTION_ORIGIN] : [`http://localhost:${devPort}`])

if (isProd) {
  serve({ directory: 'app' })
} else {
  app.setPath('userData', `${app.getPath('userData')} (development)`)
}

const dataStore = new DataStore()
const workerManager = new SchedulerWorkerManager()
const exportService = new ExportService()
const settingsStore = new SettingsStore(path.join(app.getPath('userData'), 'settings.json'))
/** Last successfully generated schedule, used by the export handlers. */
let lastSchedule: Schedule | null = null

registerIpcHandlers({
  dataStore,
  workerManager,
  exportService,
  settingsStore,
  getLastSchedule: () => lastSchedule,
  onScheduleGenerated: (schedule) => {
    lastSchedule = scheduleFromDto(schedule)
  },
  onDatasetMutated: () => {
    lastSchedule = null
  },
})

;(async () => {
  await app.whenReady()

  const mainWindow = createWindow('main', {
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    title: 'Exam Scheduler',
    webPreferences: {
      preload: path.join(import.meta.dirname, 'preload.js'),
    },
  })

  trustWebContents(mainWindow.webContents)
  // No orphaned scheduler threads: stop an active run when its window goes away (D1-4).
  mainWindow.on('closed', () => {
    void workerManager.cancel()
  })
  Menu.setApplicationMenu(buildApplicationMenu(mainWindow))
  // Keep native accelerators registered without exposing a second navigation bar.
  if (process.platform !== 'darwin') mainWindow.setMenuBarVisibility(false)

  if (isProd) {
    await mainWindow.loadURL(`${PRODUCTION_ORIGIN}/home`)
  } else {
    await mainWindow.loadURL(`http://localhost:${devPort}/home`)
    mainWindow.webContents.openDevTools()
  }
})()

app.on('before-quit', () => {
  void workerManager.cancel()
})

app.on('window-all-closed', () => {
  app.quit()
})
