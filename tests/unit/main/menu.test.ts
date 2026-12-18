import type { BrowserWindow, MenuItemConstructorOptions } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MenuCommand } from '../../../src/shared/ipcTypes'

const electron = vi.hoisted(() => ({
  app: { getName: vi.fn(), getVersion: vi.fn() },
  dialog: { showMessageBox: vi.fn() },
  Menu: { buildFromTemplate: vi.fn() },
}))

vi.mock('electron', () => electron)

const { buildApplicationMenu, buildMenuTemplate, getAppIdentity, showAboutDialog, TEAM_MEMBERS } =
  await import('../../../src/main/menu')
const { IPC_CHANNELS } = await import('../../../src/main/ipc/channels')

const originalPlatform = process.platform

function setPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', { value: platform, configurable: true })
}

function submenuOf(
  template: MenuItemConstructorOptions[],
  label: string,
): MenuItemConstructorOptions[] {
  const menu = template.find((item) => item.label === label)
  expect(menu, `${label} menu`).toBeDefined()
  return menu?.submenu as MenuItemConstructorOptions[]
}

function itemOf(
  template: MenuItemConstructorOptions[],
  menuLabel: string,
  itemLabel: string,
): MenuItemConstructorOptions {
  const item = submenuOf(template, menuLabel).find((entry) => entry.label === itemLabel)
  expect(item, `${menuLabel} > ${itemLabel}`).toBeDefined()
  return item as MenuItemConstructorOptions
}

function click(item: MenuItemConstructorOptions): void {
  const handler = item.click as unknown as () => void
  handler()
}

function fakeWindow(options: { destroyed?: boolean } = {}) {
  const send = vi.fn()
  const window = {
    isDestroyed: () => options.destroyed ?? false,
    webContents: { isDestroyed: () => false, send },
  }
  return { window: window as unknown as BrowserWindow, send }
}

beforeEach(() => {
  vi.clearAllMocks()
  electron.app.getName.mockReturnValue('Exam Scheduler')
  electron.app.getVersion.mockReturnValue('0.1.0')
  electron.dialog.showMessageBox.mockResolvedValue({ response: 0, checkboxChecked: false })
})

afterEach(() => {
  setPlatform(originalPlatform)
})

describe('buildMenuTemplate', () => {
  it('has File, View and Help menus in that order on Windows', () => {
    setPlatform('win32')
    const template = buildMenuTemplate(vi.fn(), false)
    expect(template.map((item) => item.label)).toEqual(['File', 'View', 'Help'])
  })

  it('prepends the standard app menu on macOS', () => {
    setPlatform('darwin')
    const template = buildMenuTemplate(vi.fn(), false)
    expect(template[0]).toEqual({ role: 'appMenu' })
    expect(template.slice(1).map((item) => item.label)).toEqual(['File', 'View', 'Help'])
  })

  it('File > Import Data sends open-import with CmdOrCtrl+O', () => {
    const sendCommand = vi.fn<(command: MenuCommand) => void>()
    const item = itemOf(buildMenuTemplate(sendCommand, false), 'File', 'Import Data…')
    expect(item.accelerator).toBe('CmdOrCtrl+O')
    click(item)
    expect(sendCommand).toHaveBeenCalledExactlyOnceWith('open-import')
  })

  it('File > Settings sends open-settings with CmdOrCtrl+,', () => {
    const sendCommand = vi.fn<(command: MenuCommand) => void>()
    const item = itemOf(buildMenuTemplate(sendCommand, false), 'File', 'Settings…')
    expect(item.accelerator).toBe('CmdOrCtrl+,')
    click(item)
    expect(sendCommand).toHaveBeenCalledExactlyOnceWith('open-settings')
  })

  it('File > Exit uses the quit role', () => {
    expect(itemOf(buildMenuTemplate(vi.fn(), false), 'File', 'Exit').role).toBe('quit')
  })

  it('Help > User Guide sends open-help with F1', () => {
    const sendCommand = vi.fn<(command: MenuCommand) => void>()
    const item = itemOf(buildMenuTemplate(sendCommand, false), 'Help', 'User Guide')
    expect(item.accelerator).toBe('F1')
    click(item)
    expect(sendCommand).toHaveBeenCalledExactlyOnceWith('open-help')
  })

  it('Help > Show Product Tour sends show-tour', () => {
    const sendCommand = vi.fn<(command: MenuCommand) => void>()
    const item = itemOf(buildMenuTemplate(sendCommand, false), 'Help', 'Show Product Tour')
    click(item)
    expect(sendCommand).toHaveBeenCalledExactlyOnceWith('show-tour')
  })

  it('Help > About sends open-about', () => {
    const sendCommand = vi.fn<(command: MenuCommand) => void>()
    click(itemOf(buildMenuTemplate(sendCommand, false), 'Help', 'About Exam Scheduler'))
    expect(sendCommand).toHaveBeenCalledExactlyOnceWith('open-about')
  })

  it('shows Reload and Toggle Developer Tools only in development', () => {
    const roles = (isDevelopment: boolean) =>
      submenuOf(buildMenuTemplate(vi.fn(), isDevelopment), 'View').map((item) => item.role)

    expect(roles(true)).toEqual(expect.arrayContaining(['reload', 'toggleDevTools']))
    expect(roles(false)).not.toContain('reload')
    expect(roles(false)).not.toContain('toggleDevTools')
  })

  it('always offers zoom and full screen in the View menu', () => {
    for (const isDevelopment of [true, false]) {
      const roles = submenuOf(buildMenuTemplate(vi.fn(), isDevelopment), 'View').map(
        (item) => item.role,
      )
      expect(roles).toEqual(
        expect.arrayContaining(['resetZoom', 'zoomIn', 'zoomOut', 'togglefullscreen']),
      )
    }
  })
})

describe('buildApplicationMenu', () => {
  function templateFor(window: BrowserWindow): MenuItemConstructorOptions[] {
    buildApplicationMenu(window)
    expect(electron.Menu.buildFromTemplate).toHaveBeenCalledOnce()
    return electron.Menu.buildFromTemplate.mock.calls[0][0] as MenuItemConstructorOptions[]
  }

  it('forwards renderer commands over the menu:command channel', () => {
    const { window, send } = fakeWindow()
    const template = templateFor(window)

    click(itemOf(template, 'Help', 'User Guide'))
    click(itemOf(template, 'File', 'Import Data…'))

    expect(send.mock.calls).toEqual([
      [IPC_CHANNELS.menuCommand, 'open-help'],
      [IPC_CHANNELS.menuCommand, 'open-import'],
    ])
  })

  it('opens the About dialog in the main process instead of sending open-about', () => {
    const { window, send } = fakeWindow()
    click(itemOf(templateFor(window), 'Help', 'About Exam Scheduler'))

    expect(send).not.toHaveBeenCalled()
    expect(electron.dialog.showMessageBox).toHaveBeenCalledOnce()
    expect(electron.dialog.showMessageBox.mock.calls[0][0]).toBe(window)
  })

  it('does nothing when the window has been destroyed', () => {
    const { window, send } = fakeWindow({ destroyed: true })
    const template = templateFor(window)

    click(itemOf(template, 'Help', 'User Guide'))
    click(itemOf(template, 'Help', 'About Exam Scheduler'))

    expect(send).not.toHaveBeenCalled()
    expect(electron.dialog.showMessageBox).not.toHaveBeenCalled()
  })
})

describe('About dialog', () => {
  it('shows name, version, course, term, university and every team member', () => {
    const { window } = fakeWindow()
    showAboutDialog(window)

    const options = electron.dialog.showMessageBox.mock.calls[0][1] as {
      message: string
      detail: string
    }
    expect(options.message).toBe('Exam Scheduler')
    expect(options.detail).toContain('Version 0.1.0')
    expect(options.detail).toContain('SE302 Software Engineering – Section 1, Team 11')
    expect(options.detail).toContain('2026-2027 Fall')
    expect(options.detail).toContain('Izmir University of Economics')
    expect(TEAM_MEMBERS).toHaveLength(6)
    for (const member of TEAM_MEMBERS) {
      expect(options.detail).toContain(`${member.name}: ${member.role}`)
    }
  })

  it('falls back to package.json values when Electron reports its own name and version', () => {
    electron.app.getName.mockReturnValue('Electron')
    electron.app.getVersion.mockReturnValue(process.versions.electron ?? '45.0.0')

    expect(getAppIdentity()).toEqual({ name: 'Exam Scheduler', version: '0.1.0' })
  })
})
