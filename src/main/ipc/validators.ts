/**
 * @file validators.ts
 * @module main/ipc
 *
 * Responsibility: Runtime validation of the payloads the renderer sends over IPC. The
 * renderer is treated as untrusted: types, shapes, value ranges and string lengths are
 * checked before any request reaches the DataStore, the worker or the file system.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 * References: SRS NFR-02, NFR-03, FR-05, FR-08
 */
import path from 'node:path'
import { DEFAULT_SCHEDULER_CONFIG } from '../../core/config/defaults'
import type {
  ExportFormat,
  ImportFileRequest,
  InputCategory,
  SchedulerRunRequest,
} from '../../shared/ipcTypes'
import { InvalidInputError } from './invoke'

const INPUT_CATEGORIES: readonly InputCategory[] = [
  'students',
  'courses',
  'classrooms',
  'attendance',
]
const EXPORT_FORMATS: readonly ExportFormat[] = ['csv', 'xlsx', 'pdf']

/** Longest accepted file path (Windows long paths go up to 32,767 UTF-16 units). */
export const MAX_FILE_PATH_LENGTH = 4096

/** Upper limits of a run request; the relaxation limits are the largest valid period. */
export const MAX_DAYS_COUNT = DEFAULT_SCHEDULER_CONFIG.relaxation.maxDaysCount
export const MAX_SLOTS_PER_DAY = DEFAULT_SCHEDULER_CONFIG.relaxation.maxSlotsPerDay

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function expectArgCount(args: readonly unknown[], count: number): void {
  if (args.length !== count) {
    throw new InvalidInputError(`Expected ${count} argument(s) but received ${args.length}.`)
  }
}

function expectKeys(value: Record<string, unknown>, keys: readonly string[]): void {
  const unexpected = Object.keys(value).filter((key) => !keys.includes(key))
  if (unexpected.length > 0) {
    throw new InvalidInputError(`Unexpected field(s): ${unexpected.join(', ')}.`)
  }
}

export function parseInputCategory(value: unknown): InputCategory {
  if (typeof value !== 'string' || !INPUT_CATEGORIES.includes(value as InputCategory)) {
    throw new InvalidInputError(
      `Unknown input category. Expected one of: ${INPUT_CATEGORIES.join(', ')}.`,
    )
  }
  return value as InputCategory
}

export function parseFilePath(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new InvalidInputError('The file path is missing.')
  }
  if (value.length > MAX_FILE_PATH_LENGTH) {
    throw new InvalidInputError('The file path is too long.')
  }
  if (value.includes('\0')) {
    throw new InvalidInputError('The file path contains invalid characters.')
  }
  if (!path.isAbsolute(value)) {
    throw new InvalidInputError('The file path must be absolute.')
  }
  return value
}

function parseBoundedInteger(value: unknown, label: string, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > max) {
    throw new InvalidInputError(`${label} must be a whole number between 1 and ${max}.`)
  }
  return value
}

export function parseImportFileArgs(args: readonly unknown[]): [ImportFileRequest] {
  expectArgCount(args, 1)
  const [request] = args
  if (!isPlainObject(request)) throw new InvalidInputError('The import request is malformed.')
  expectKeys(request, ['category', 'filePath'])
  return [
    { category: parseInputCategory(request.category), filePath: parseFilePath(request.filePath) },
  ]
}

export function parseCategoryArgs(args: readonly unknown[]): [InputCategory] {
  expectArgCount(args, 1)
  return [parseInputCategory(args[0])]
}

export function parseNoArgs(args: readonly unknown[]): [] {
  expectArgCount(args, 0)
  return []
}

export function parseSchedulerRunArgs(args: readonly unknown[]): [SchedulerRunRequest] {
  expectArgCount(args, 1)
  const [request] = args
  if (!isPlainObject(request)) throw new InvalidInputError('The scheduling request is malformed.')
  expectKeys(request, ['daysCount', 'slotsPerDay'])
  return [
    {
      daysCount: parseBoundedInteger(request.daysCount, 'Number of exam days', MAX_DAYS_COUNT),
      slotsPerDay: parseBoundedInteger(request.slotsPerDay, 'Slots per day', MAX_SLOTS_PER_DAY),
    },
  ]
}

export function parseExportArgs(args: readonly unknown[]): [ExportFormat] {
  expectArgCount(args, 1)
  const [format] = args
  if (typeof format !== 'string' || !EXPORT_FORMATS.includes(format as ExportFormat)) {
    throw new InvalidInputError(
      `Unknown export format. Expected one of: ${EXPORT_FORMATS.join(', ')}.`,
    )
  }
  return [format as ExportFormat]
}
