import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ElectronApi, SchedulerProgress } from '../../../src/shared/ipcTypes'

const electron = await vi.hoisted(async () => {
  // Real EventEmitter so listeners can be added, emitted and removed like ipcRenderer.
  const { EventEmitter } = await import('node:events')
  const ipcRenderer = Object.assign(new EventEmitter(), { invoke: vi.fn() })
  return {
    contextBridge: { exposeInMainWorld: vi.fn() },
    ipcRenderer,
    webUtils: { getPathForFile: vi.fn() },
  }
})

vi.mock('electron', () => electron)

const { IPC_CHANNELS } = await import('../../../src/main/ipc/channels')
await import('../../../src/main/preload')

// Copied at load time, before any per-test mock reset.
const exposeCalls = [...electron.contextBridge.exposeInMainWorld.mock.calls]
const exposeCall = exposeCalls[0]
const exposed = exposeCall[1] as ElectronApi

const progress: SchedulerProgress = { phase: 'searching', percent: 40, message: 'Searching…' }

beforeEach(() => {
  electron.ipcRenderer.invoke.mockReset()
  electron.ipcRenderer.removeAllListeners()
})

describe('preload window.api', () => {
  it('is exposed once as "api" through contextBridge', () => {
    expect(exposeCalls).toHaveLength(1)
    expect(exposeCall[0]).toBe('api')
  })

  it('exposes exactly the agreed functions', () => {
    expect(Object.keys(exposed).sort()).toEqual([
      'cancelScheduler',
      'exportDataset',
      'exportDetailed',
      'exportSchedule',
      'getDataset',
      'getImportStatus',
      'getPathForFile',
      'getSettings',
      'importFile',
      'mutateDataset',
      'onMenuCommand',
      'onSchedulerProgress',
      'removeFile',
      'resetSettings',
      'runScheduler',
      'saveSettings',
    ])
    for (const value of Object.values(exposed)) expect(typeof value).toBe('function')
  })

  it('does not leak ipcRenderer or any of its methods', () => {
    const values: unknown[] = Object.values(exposed)
    expect(values).not.toContain(electron.ipcRenderer)
    expect(values).not.toContain(electron.ipcRenderer.invoke)
    expect(values).not.toContain(electron.ipcRenderer.on)
    expect(values).not.toContain(electron.ipcRenderer.emit)
    expect(Object.keys(exposed)).not.toEqual(
      expect.arrayContaining(['ipcRenderer', 'invoke', 'send', 'on', 'require']),
    )
  })

  it('forwards each call to its own invoke channel with the given arguments', async () => {
    electron.ipcRenderer.invoke.mockResolvedValue({ ok: true, data: null })

    await exposed.importFile({ category: 'students', filePath: '/data/students.csv' })
    await exposed.removeFile('courses')
    await exposed.getImportStatus()
    await exposed.getDataset()
    await exposed.mutateDataset({ kind: 'addStudent', studentId: 'Std_1' })
    await exposed.exportDataset()
    await exposed.getSettings()
    await exposed.resetSettings()
    await exposed.runScheduler({ daysCount: 5, slotsPerDay: 4 })
    await exposed.cancelScheduler()
    await exposed.exportSchedule('csv')
    await exposed.exportDetailed({ format: 'xlsx', scope: 'full' })

    expect(electron.ipcRenderer.invoke.mock.calls).toEqual([
      [IPC_CHANNELS.importFile, { category: 'students', filePath: '/data/students.csv' }],
      [IPC_CHANNELS.removeFile, 'courses'],
      [IPC_CHANNELS.getImportStatus],
      [IPC_CHANNELS.getDataset],
      [IPC_CHANNELS.mutateDataset, { kind: 'addStudent', studentId: 'Std_1' }],
      [IPC_CHANNELS.exportDataset],
      [IPC_CHANNELS.getSettings],
      [IPC_CHANNELS.resetSettings],
      [IPC_CHANNELS.schedulerRun, { daysCount: 5, slotsPerDay: 4 }],
      [IPC_CHANNELS.schedulerCancel],
      [IPC_CHANNELS.exportSchedule, 'csv'],
      [IPC_CHANNELS.exportDetailed, { format: 'xlsx', scope: 'full' }],
    ])
  })

  it('returns the structured result from the main process unchanged', async () => {
    const result = { ok: false, error: { code: 'BUSY', message: 'Busy.' } }
    electron.ipcRenderer.invoke.mockResolvedValue(result)
    await expect(exposed.runScheduler({ daysCount: 5, slotsPerDay: 4 })).resolves.toBe(result)
  })

  it('onSchedulerProgress passes only the payload, never the IpcRendererEvent', () => {
    const callback = vi.fn()
    exposed.onSchedulerProgress(callback)

    const fakeEvent = { sender: electron.ipcRenderer, senderId: 0 }
    electron.ipcRenderer.emit(IPC_CHANNELS.schedulerProgress, fakeEvent, progress)

    expect(callback).toHaveBeenCalledOnce()
    expect(callback.mock.calls[0]).toEqual([progress])
  })

  it('unsubscribe removes exactly that listener', () => {
    const first = vi.fn()
    const second = vi.fn()
    const unsubscribeFirst = exposed.onSchedulerProgress(first)
    exposed.onSchedulerProgress(second)
    expect(electron.ipcRenderer.listenerCount(IPC_CHANNELS.schedulerProgress)).toBe(2)

    unsubscribeFirst()
    electron.ipcRenderer.emit(IPC_CHANNELS.schedulerProgress, {}, progress)

    expect(electron.ipcRenderer.listenerCount(IPC_CHANNELS.schedulerProgress)).toBe(1)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledExactlyOnceWith(progress)
  })

  it('onMenuCommand passes only the command and can be unsubscribed', () => {
    const callback = vi.fn()
    const unsubscribe = exposed.onMenuCommand(callback)
    electron.ipcRenderer.emit(IPC_CHANNELS.menuCommand, {}, 'open-help')
    unsubscribe()
    electron.ipcRenderer.emit(IPC_CHANNELS.menuCommand, {}, 'open-import')

    expect(callback.mock.calls).toEqual([['open-help']])
    expect(electron.ipcRenderer.listenerCount(IPC_CHANNELS.menuCommand)).toBe(0)
  })

  it('getPathForFile delegates to webUtils.getPathForFile', () => {
    electron.webUtils.getPathForFile.mockReturnValue('/data/students.csv')
    const file = { name: 'students.csv', size: 10 }
    expect(exposed.getPathForFile(file)).toBe('/data/students.csv')
    expect(electron.webUtils.getPathForFile).toHaveBeenCalledWith(file)
  })
})
