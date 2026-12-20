import { examDates, validDay } from '../../core/config/examPeriod'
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
import { normalizeAppSettings, SETTINGS_LIMITS } from '../../core/config/settings'
import type {
  AppSettingsDto,
  DatasetMutation,
  DetailedExportRequest,
  ExportFormat,
  ExportScope,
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
const EXPORT_SCOPES: readonly ExportScope[] = [
  'full',
  'courses',
  'course',
  'classrooms',
  'classroom',
  'students',
  'student',
  'daily',
  'rosters',
]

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

function parseNonEmptyString(value: unknown, label: string, maxLength = 200): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidInputError(`${label} is missing.`)
  }
  if (value.length > maxLength) {
    throw new InvalidInputError(`${label} is too long.`)
  }
  return value.trim()
}

function parseStringArray(value: unknown, label: string, maxItems = 50_000): string[] {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new InvalidInputError(`${label} must be an array of identifiers.`)
  }
  const result: string[] = []
  for (const item of value) {
    if (typeof item !== 'string' || item.length > 200) {
      throw new InvalidInputError(`${label} contains an invalid entry.`)
    }
    result.push(item.trim())
  }
  return result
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

function parseBoundedInteger(value: unknown, label: string, max: number, min = 1): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new InvalidInputError(`${label} must be a whole number between ${min} and ${max}.`)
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

export function parseSchedulerRunArgs(
  args: readonly unknown[],
  maxDays = MAX_DAYS_COUNT,
  maxSlots = MAX_SLOTS_PER_DAY,
): [SchedulerRunRequest] {
  expectArgCount(args, 1)
  const [request] = args
  if (!isPlainObject(request)) throw new InvalidInputError('The scheduling request is malformed.')
  expectKeys(request, ['daysCount', 'slotsPerDay', 'period'])
  const period = request.period
  if (period !== undefined) {
    if (!isPlainObject(period)) throw new InvalidInputError('Invalid exam period.')
    expectKeys(period, ['start', 'end', 'skipWeekends'])
    const { start, end, skipWeekends } = period
    if (
      !validDay(start) ||
      !validDay(end) ||
      typeof skipWeekends !== 'boolean' ||
      !request.daysCount ||
      examDates({ start, end, skipWeekends }).length !== request.daysCount
    )
      throw new InvalidInputError('Invalid exam period.')
    return [
      {
        period: { start, end, skipWeekends },
        daysCount: parseBoundedInteger(
          request.daysCount,
          'Number of exam days',
          SETTINGS_LIMITS.maxDays,
        ),
        slotsPerDay: parseBoundedInteger(request.slotsPerDay, 'Slots per day', maxSlots),
      },
    ]
  }
  return [
    {
      daysCount: parseBoundedInteger(request.daysCount, 'Number of exam days', maxDays),
      slotsPerDay: parseBoundedInteger(request.slotsPerDay, 'Slots per day', maxSlots),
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

export function parseDetailedExportArgs(args: readonly unknown[]): [DetailedExportRequest] {
  expectArgCount(args, 1)
  const [request] = args
  if (!isPlainObject(request)) throw new InvalidInputError('The export request is malformed.')
  expectKeys(request, ['format', 'scope', 'targetId', 'dayIndex', 'language'])

  const [format] = parseExportArgs([request.format])
  if (typeof request.scope !== 'string' || !EXPORT_SCOPES.includes(request.scope as ExportScope)) {
    throw new InvalidInputError(
      `Unknown export scope. Expected one of: ${EXPORT_SCOPES.join(', ')}.`,
    )
  }
  const scope = request.scope as ExportScope

  let targetId: string | undefined
  if (request.targetId !== undefined) {
    targetId = parseNonEmptyString(request.targetId, 'Target ID')
  }
  if ((scope === 'course' || scope === 'classroom' || scope === 'student') && !targetId) {
    throw new InvalidInputError(`A target ID is required for "${scope}" export.`)
  }

  let dayIndex: number | undefined
  if (request.dayIndex !== undefined) {
    dayIndex = parseBoundedInteger(request.dayIndex, 'Day index', SETTINGS_LIMITS.maxDays - 1, 0)
  }

  let language: 'tr' | 'en' | undefined
  if (request.language !== undefined) {
    if (request.language !== 'tr' && request.language !== 'en') {
      throw new InvalidInputError('Language must be "tr" or "en".')
    }
    language = request.language
  }

  return [{ format, scope, targetId, dayIndex, language }]
}

export function parseAppSettingsArgs(args: readonly unknown[]): [AppSettingsDto] {
  expectArgCount(args, 1)
  const [raw] = args
  if (!isPlainObject(raw)) throw new InvalidInputError('The settings payload is malformed.')
  return [normalizeAppSettings(raw)]
}

export function parseDatasetMutationArgs(args: readonly unknown[]): [DatasetMutation] {
  expectArgCount(args, 1)
  const [raw] = args
  if (!isPlainObject(raw) || typeof raw.kind !== 'string') {
    throw new InvalidInputError('The dataset mutation payload is malformed.')
  }

  switch (raw.kind) {
    case 'addStudent':
      expectKeys(raw, ['kind', 'studentId', 'courseIds'])
      return [
        {
          kind: 'addStudent',
          ...(raw.courseIds === undefined
            ? {}
            : { courseIds: parseStringArray(raw.courseIds, 'Course codes') }),
          studentId: parseNonEmptyString(raw.studentId, 'Student ID'),
        },
      ]
    case 'renameStudent':
      expectKeys(raw, ['kind', 'oldId', 'newId'])
      return [
        {
          kind: 'renameStudent',
          oldId: parseNonEmptyString(raw.oldId, 'Old student ID'),
          newId: parseNonEmptyString(raw.newId, 'New student ID'),
        },
      ]
    case 'deleteStudent':
      expectKeys(raw, ['kind', 'studentId'])
      return [
        { kind: 'deleteStudent', studentId: parseNonEmptyString(raw.studentId, 'Student ID') },
      ]
    case 'addCourse':
      expectKeys(raw, ['kind', 'courseId', 'studentIds'])
      return [
        {
          kind: 'addCourse',
          ...(raw.studentIds === undefined
            ? {}
            : { studentIds: parseStringArray(raw.studentIds, 'Student IDs') }),
          courseId: parseNonEmptyString(raw.courseId, 'Course code'),
        },
      ]
    case 'renameCourse':
      expectKeys(raw, ['kind', 'oldId', 'newId'])
      return [
        {
          kind: 'renameCourse',
          oldId: parseNonEmptyString(raw.oldId, 'Old course code'),
          newId: parseNonEmptyString(raw.newId, 'New course code'),
        },
      ]
    case 'deleteCourse':
      expectKeys(raw, ['kind', 'courseId'])
      return [{ kind: 'deleteCourse', courseId: parseNonEmptyString(raw.courseId, 'Course code') }]
    case 'addClassroom':
      expectKeys(raw, ['kind', 'classroomId', 'capacity'])
      return [
        {
          kind: 'addClassroom',
          classroomId: parseNonEmptyString(raw.classroomId, 'Classroom ID'),
          capacity: parseBoundedInteger(
            raw.capacity,
            'Classroom capacity',
            Number.MAX_SAFE_INTEGER,
          ),
        },
      ]
    case 'updateClassroom':
      expectKeys(raw, ['kind', 'oldId', 'classroomId', 'capacity'])
      return [
        {
          kind: 'updateClassroom',
          oldId: parseNonEmptyString(raw.oldId, 'Old classroom ID'),
          classroomId: parseNonEmptyString(raw.classroomId, 'Classroom ID'),
          capacity: parseBoundedInteger(
            raw.capacity,
            'Classroom capacity',
            Number.MAX_SAFE_INTEGER,
          ),
        },
      ]
    case 'deleteClassroom':
      expectKeys(raw, ['kind', 'classroomId'])
      return [
        {
          kind: 'deleteClassroom',
          classroomId: parseNonEmptyString(raw.classroomId, 'Classroom ID'),
        },
      ]
    case 'setCourseStudents':
      expectKeys(raw, ['kind', 'courseId', 'studentIds'])
      return [
        {
          kind: 'setCourseStudents',
          courseId: parseNonEmptyString(raw.courseId, 'Course code'),
          studentIds: parseStringArray(raw.studentIds, 'Student IDs'),
        },
      ]
    case 'setStudentCourses':
      expectKeys(raw, ['kind', 'studentId', 'courseIds'])
      return [
        {
          kind: 'setStudentCourses',
          studentId: parseNonEmptyString(raw.studentId, 'Student ID'),
          courseIds: parseStringArray(raw.courseIds, 'Course codes'),
        },
      ]
    default:
      throw new InvalidInputError(`Unknown dataset mutation kind: "${raw.kind}".`)
  }
}
