import type { BrowserWindowConstructorOptions } from 'electron'
import { describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => {
  const created: BrowserWindowConstructorOptions[] = []
  class BrowserWindow {
    constructor(options: BrowserWindowConstructorOptions) {
      created.push(options)
    }
    on = vi.fn()
  }
  const display = { bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
  return {
    created,
    BrowserWindow,
    screen: { getPrimaryDisplay: () => display, getAllDisplays: () => [display] },
  }
})

vi.mock('electron', () => electron)
vi.mock('electron-store', () => ({
  default: class {
    get(_key: string, fallback: unknown) {
      return fallback
    }
    set() {}
  },
}))

const { createWindow, SECURE_WEB_PREFERENCES } =
  await import('../../../src/main/helpers/createWindow')

describe('createWindow security settings', () => {
  it('turns on contextIsolation and sandbox and turns off nodeIntegration', () => {
    createWindow('main', {
      width: 800,
      height: 600,
      webPreferences: { preload: '/app/preload.js' },
    })
    const webPreferences = electron.created.at(-1)?.webPreferences

    expect(webPreferences).toMatchObject({
      preload: '/app/preload.js',
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: true,
      webSecurity: true,
    })
  })

  it('cannot be weakened by the caller', () => {
    createWindow('main', {
      width: 800,
      height: 600,
      webPreferences: {
        contextIsolation: false,
        nodeIntegration: true,
        sandbox: false,
        webSecurity: false,
      },
    })

    expect(electron.created.at(-1)?.webPreferences).toMatchObject(SECURE_WEB_PREFERENCES)
  })
})
