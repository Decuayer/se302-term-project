/**
 * @file menu.ts
 * @module main
 *
 * Responsibility: Native application menu (File, View, Help) built with the Electron
 * Menu API. Menu items that open renderer screens are forwarded as MenuCommand
 * events over IPC; About is shown as a native dialog.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-2
 * References: docs/md/description.md (help menus), SRS FR-14, Sec. 6 step 6
 */
import { app, dialog, Menu } from 'electron'
import type { BrowserWindow, MenuItemConstructorOptions } from 'electron'
import packageJson from '../../package.json'
import type { MenuCommand } from '../shared/ipcTypes'
import { IPC_CHANNELS } from './ipc/channels'

/** Product name shown to users; matches `productName` in package.json and electron-builder.yml. */
export const PRODUCT_NAME = 'Exam Scheduler'

/** Team members and roles shown in the About dialog (README "Team and module ownership"). */
export const TEAM_MEMBERS: readonly { name: string; role: string }[] = [
  { name: 'Demir Cücü', role: 'Electron Platform & IPC (Project Manager)' },
  { name: 'Mehmet Çağan Karataş', role: 'Data Parsing & I/O' },
  { name: 'Çağrı Taşöz', role: 'Constraint Validation' },
  { name: 'Alp Salın', role: 'CSP Engine' },
  { name: 'Kutluay Aydın', role: 'Frontend - Import & Dashboard' },
  { name: 'Utku Durmaz', role: 'Frontend - Matrix & Student, QA' },
]

/**
 * Builds the application menu for `mainWindow`.
 * Expected items: File (Import Data, Exit), View (Reload, Toggle DevTools in development),
 * Help (User Guide, About).
 */
export function buildApplicationMenu(mainWindow: BrowserWindow): Menu {
  const sendCommand = (command: MenuCommand): void => {
    if (mainWindow.isDestroyed()) return
    if (command === 'open-about') {
      showAboutDialog(mainWindow)
      return
    }
    if (mainWindow.webContents.isDestroyed()) return
    mainWindow.webContents.send(IPC_CHANNELS.menuCommand, command)
  }

  // Same development check as main.ts.
  const isDevelopment = process.env.NODE_ENV !== 'production'
  return Menu.buildFromTemplate(buildMenuTemplate(sendCommand, isDevelopment))
}

/** Menu template; separated from buildApplicationMenu so it can be unit tested. */
export function buildMenuTemplate(
  sendCommand: (command: MenuCommand) => void,
  isDevelopment: boolean,
): MenuItemConstructorOptions[] {
  const developmentItems: MenuItemConstructorOptions[] = isDevelopment
    ? [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }]
    : []

  const template: MenuItemConstructorOptions[] = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Import Data…',
          accelerator: 'CmdOrCtrl+O',
          click: () => sendCommand('open-import'),
        },
        {
          label: 'Settings…',
          accelerator: 'CmdOrCtrl+,',
          click: () => sendCommand('open-settings'),
        },
        { type: 'separator' },
        { label: 'Exit', role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: [
        ...developmentItems,
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      role: 'help',
      submenu: [
        {
          label: 'User Guide',
          accelerator: 'F1',
          click: () => sendCommand('open-help'),
        },
        {
          label: 'Show Product Tour',
          click: () => sendCommand('show-tour'),
        },
        { type: 'separator' },
        {
          label: `About ${PRODUCT_NAME}`,
          accelerator: 'CmdOrCtrl+F1',
          click: () => sendCommand('open-about'),
        },
      ],
    },
  ]

  // On macOS the first menu is always the application menu; without this entry the
  // File menu would be shown under the app name.
  if (process.platform === 'darwin') {
    template.unshift({ role: 'appMenu' })
  }

  return template
}

/**
 * Name and version of the running app. When Electron is started without the app's
 * package.json (e.g. `electron` launched on a bare script), it reports its own name
 * and version; fall back to the values from package.json in that case.
 */
export function getAppIdentity(): { name: string; version: string } {
  const name = app.getName()
  const version = app.getVersion()
  const isElectronDefault = name === 'Electron' || version === process.versions.electron
  return isElectronDefault
    ? { name: PRODUCT_NAME, version: packageJson.version }
    : { name: name || PRODUCT_NAME, version }
}

/** Shows the About dialog with product name, version, team and course information. */
export function showAboutDialog(mainWindow: BrowserWindow): void {
  const { name, version } = getAppIdentity()
  const team = TEAM_MEMBERS.map((member) => `• ${member.name}: ${member.role}`).join('\n')

  void dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: `About ${name}`,
    message: `${name}`,
    detail: [
      `Version ${version}`,
      '',
      'SE302 Software Engineering – Section 1, Team 11',
      '2026-2027 Fall',
      'Izmir University of Economics',
      '',
      'Team:',
      team,
    ].join('\n'),
    buttons: ['OK'],
    noLink: true,
  })
}
