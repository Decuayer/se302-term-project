/**
 * @file invoke.ts
 * @module main/ipc
 *
 * Responsibility: Registers invoke handlers with the same safety net for every channel:
 * reject foreign senders, validate the untrusted payload, and turn every failure into an
 * IpcResult error with a stable code and a readable message (NFR-03). Nothing thrown in a
 * handler ever reaches the renderer as a raw exception.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 * References: architecture.png (Security & IPC Layer), SRS NFR-02, NFR-03
 */
import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { ParseError } from '../../core/parser/ParseError'
import { NotImplementedError } from '../../shared/errors'
import type {
  IpcError,
  IpcErrorCode,
  IpcInvokeChannel,
  IpcInvokeContract,
  IpcResult,
} from '../../shared/ipcTypes'
import { isTrustedSender } from './security'

export function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data }
}

export function fail<T = never>(code: IpcErrorCode, message: string): IpcResult<T> {
  return { ok: false, error: { code, message } }
}

/** Thrown by validators; converted to an INVALID_INPUT result. */
export class InvalidInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidInputError'
  }
}

/** Logs failures that are not expected skeleton or validation errors (main-process log only). */
export function logUnexpectedError(channel: string, error: unknown): void {
  if (error instanceof InvalidInputError || error instanceof NotImplementedError) return
  console.error(`[ipc] ${channel} failed:`, error)
}

/** Maps any thrown value to an error the user can understand. Never leaks stack traces. */
export function toIpcError(error: unknown): IpcError {
  if (error instanceof InvalidInputError) {
    return { code: 'INVALID_INPUT', message: error.message }
  }
  if (error instanceof NotImplementedError) {
    return {
      code: 'NOT_IMPLEMENTED',
      message: `This feature is not available yet (task ${error.taskId}).`,
    }
  }
  if (error instanceof ParseError) {
    return { code: 'IMPORT_FAILED', message: error.message }
  }
  return {
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred. Please try again or restart the application.',
  }
}

type Args<C extends IpcInvokeChannel> = IpcInvokeContract[C]['args']
type Result<C extends IpcInvokeChannel> = IpcInvokeContract[C]['result']

export interface InvokeHandlerDefinition<C extends IpcInvokeChannel> {
  /** Checks the raw arguments and returns them typed; throws InvalidInputError otherwise. */
  parse(args: readonly unknown[]): Args<C>
  /** Runs the request. Thrown errors are converted with toIpcError. */
  run(event: IpcMainInvokeEvent, ...args: Args<C>): Promise<Result<C>> | Result<C>
}

/** The guarded handler; exported so tests can call it without Electron. */
export function createInvokeHandler<C extends IpcInvokeChannel>(
  channel: C,
  definition: InvokeHandlerDefinition<C>,
): (event: IpcMainInvokeEvent, ...rawArgs: unknown[]) => Promise<Result<C>> {
  return async (event, ...rawArgs) => {
    if (!isTrustedSender(event)) {
      return fail('FORBIDDEN', 'This request was rejected because it did not come from the app.')
    }
    try {
      const args = definition.parse(rawArgs)
      return await definition.run(event, ...args)
    } catch (error) {
      // Unexpected failures are logged in the main process; the renderer only gets the code.
      logUnexpectedError(channel, error)
      return { ok: false, error: toIpcError(error) }
    }
  }
}

/** Registers a guarded invoke handler; replaces an earlier handler on the same channel. */
export function handleInvoke<C extends IpcInvokeChannel>(
  channel: C,
  definition: InvokeHandlerDefinition<C>,
): void {
  ipcMain.removeHandler(channel)
  ipcMain.handle(channel, createInvokeHandler(channel, definition))
}
