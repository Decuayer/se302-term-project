/**
 * @file settings.ts
 * @module core/config
 *
 * Responsibility: User-configurable application and algorithm settings schema,
 * official defaults (aligned with T-0 / D-01..D-10), quick presets, validation/normalization,
 * and conversion to SchedulerConfig. Pure TypeScript with no Electron dependencies.
 */
import type { ExportFormat, RelaxationStepDto } from '../../shared/ipcTypes'
import {
  DEFAULT_PRIORITY_ORDER,
  DEFAULT_SCHEDULER_CONFIG,
  type CourseOrderingStrategy,
  type RankingCriterion,
  type RoomStrategy,
  type SchedulerConfig,
  type SlotPreference,
} from './defaults'

export type AlgorithmPresetId =
  'balanced' | 'minimizeRooms' | 'dayBalanceFirst' | 'chronologicalFirst'

export interface AppSettings {
  algorithm: {
    priorityOrder: RankingCriterion[]
    roomStrategy: RoomStrategy
    courseOrdering: CourseOrderingStrategy
    slotPreference: SlotPreference
    scoringWeights: {
      dayBalance: number
      classroomUsage: number
    }
    allowMultiRoomCourses: boolean
  }
  period: {
    defaultDaysCount: number
    defaultSlotsPerDay: number
    slotLabels: string[]
    /** Optional ISO YYYY-MM-DD start date for calendar labels in exports/details; null uses "Day N". */
    startDate: string | null
    skipWeekends: boolean
  }
  relaxation: {
    enabled: boolean
    maxSlotsPerDay: number
    maxDaysCount: number
    order: RelaxationStepDto['kind'][]
  }
  system: {
    /** Worker timeout in seconds (5..300, default 60 per D-05). */
    schedulerTimeoutSec: number
    institutionName: string
    examTermTitle: string
    /** Default DataTable page size (0 = show all rows). */
    defaultPageSize: number
  }
  export: {
    defaultFormat: ExportFormat
    csvDelimiter: ',' | ';'
    csvIncludeBom: boolean
    includeSignatureColumn: boolean
    includeStudentRostersInFullExport: boolean
  }
}

export const ALL_RANKING_CRITERIA: readonly RankingCriterion[] = [...DEFAULT_PRIORITY_ORDER]

export const SETTINGS_LIMITS = {
  minDays: 1,
  maxDays: 30,
  minSlotsPerDay: 1,
  maxSlotsPerDay: 12,
  minWeight: 0,
  maxWeight: 10,
  minTimeoutSec: 5,
  maxTimeoutSec: 300,
  pageSizes: [0, 15, 25, 50, 100] as const,
} as const

export const DEFAULT_APP_SETTINGS: AppSettings = {
  algorithm: {
    priorityOrder: [...DEFAULT_PRIORITY_ORDER],
    roomStrategy: 'balanced',
    courseOrdering: 'degreeThenSize',
    slotPreference: 'earliest',
    scoringWeights: {
      dayBalance: DEFAULT_SCHEDULER_CONFIG.scoringWeights.dayBalance,
      classroomUsage: DEFAULT_SCHEDULER_CONFIG.scoringWeights.classroomUsage,
    },
    allowMultiRoomCourses: DEFAULT_SCHEDULER_CONFIG.allowMultiRoomCourses,
  },
  period: {
    defaultDaysCount: DEFAULT_SCHEDULER_CONFIG.daysCount,
    defaultSlotsPerDay: DEFAULT_SCHEDULER_CONFIG.slotsPerDay,
    slotLabels: [...DEFAULT_SCHEDULER_CONFIG.slotLabels],
    startDate: null,
    skipWeekends: false,
  },
  relaxation: {
    enabled: true,
    maxSlotsPerDay: DEFAULT_SCHEDULER_CONFIG.relaxation.maxSlotsPerDay,
    maxDaysCount: DEFAULT_SCHEDULER_CONFIG.relaxation.maxDaysCount,
    order: [...DEFAULT_SCHEDULER_CONFIG.relaxation.order],
  },
  system: {
    schedulerTimeoutSec: 60,
    institutionName: 'İzmir University of Economics',
    examTermTitle: '2026-2027 Fall Midterm Examinations',
    defaultPageSize: 0,
  },
  export: {
    defaultFormat: 'xlsx',
    csvDelimiter: ',',
    csvIncludeBom: true,
    includeSignatureColumn: true,
    includeStudentRostersInFullExport: true,
  },
}

export const ALGORITHM_PRESETS: Record<
  AlgorithmPresetId,
  Pick<
    AppSettings['algorithm'],
    'priorityOrder' | 'roomStrategy' | 'courseOrdering' | 'slotPreference' | 'scoringWeights'
  >
> = {
  balanced: {
    priorityOrder: [
      'roomFit',
      'dayBalance',
      'chronological',
      'roomDayBalance',
      'roomPeriodBalance',
    ],
    roomStrategy: 'balanced',
    courseOrdering: 'degreeThenSize',
    slotPreference: 'earliest',
    scoringWeights: { dayBalance: 1, classroomUsage: 1 },
  },
  minimizeRooms: {
    priorityOrder: [
      'roomFit',
      'roomPeriodBalance',
      'dayBalance',
      'chronological',
      'roomDayBalance',
    ],
    roomStrategy: 'minimizeRooms',
    courseOrdering: 'degreeThenSize',
    slotPreference: 'earliest',
    scoringWeights: { dayBalance: 1, classroomUsage: 1 },
  },
  dayBalanceFirst: {
    priorityOrder: [
      'dayBalance',
      'roomFit',
      'roomDayBalance',
      'roomPeriodBalance',
      'chronological',
    ],
    roomStrategy: 'balanced',
    courseOrdering: 'sizeThenDegree',
    slotPreference: 'earliest',
    scoringWeights: { dayBalance: 2, classroomUsage: 1 },
  },
  chronologicalFirst: {
    priorityOrder: [
      'chronological',
      'roomFit',
      'dayBalance',
      'roomDayBalance',
      'roomPeriodBalance',
    ],
    roomStrategy: 'balanced',
    courseOrdering: 'degreeThenSize',
    slotPreference: 'earliest',
    scoringWeights: { dayBalance: 0, classroomUsage: 1 },
  },
}

/** Deep-clones AppSettings so callers can mutate draft state safely. */
export function cloneAppSettings(settings: AppSettings = DEFAULT_APP_SETTINGS): AppSettings {
  return {
    algorithm: {
      ...settings.algorithm,
      priorityOrder: [...settings.algorithm.priorityOrder],
      scoringWeights: { ...settings.algorithm.scoringWeights },
    },
    period: {
      ...settings.period,
      slotLabels: [...settings.period.slotLabels],
    },
    relaxation: {
      ...settings.relaxation,
      order: [...settings.relaxation.order],
    },
    system: { ...settings.system },
    export: { ...settings.export },
  }
}

const VALID_CRITERIA = new Set<string>(ALL_RANKING_CRITERIA)
const VALID_ROOM_STRATEGIES = new Set<string>(['balanced', 'minimizeRooms'])
const VALID_COURSE_ORDERINGS = new Set<string>(['degreeThenSize', 'sizeThenDegree', 'codeAsc'])
const VALID_SLOT_PREFERENCES = new Set<string>(['earliest', 'latest'])
const VALID_RELAX_KINDS = new Set<string>(['addSlotPerDay', 'addDay'])
const VALID_EXPORT_FORMATS = new Set<string>(['csv', 'xlsx', 'pdf'])
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const rounded = Math.round(value)
  return Math.min(max, Math.max(min, rounded))
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

function normalizePriorityOrder(input: unknown): RankingCriterion[] {
  const seen = new Set<RankingCriterion>()
  const result: RankingCriterion[] = []
  if (Array.isArray(input)) {
    for (const item of input) {
      if (typeof item === 'string' && VALID_CRITERIA.has(item)) {
        const criterion = item as RankingCriterion
        if (!seen.has(criterion)) {
          seen.add(criterion)
          result.push(criterion)
        }
      }
    }
  }
  for (const criterion of DEFAULT_PRIORITY_ORDER) {
    if (!seen.has(criterion)) result.push(criterion)
  }
  return result
}

function normalizeRelaxOrder(input: unknown): RelaxationStepDto['kind'][] {
  if (!Array.isArray(input)) return [...DEFAULT_APP_SETTINGS.relaxation.order]
  const seen = new Set<RelaxationStepDto['kind']>()
  const result: RelaxationStepDto['kind'][] = []
  for (const item of input) {
    if (typeof item === 'string' && VALID_RELAX_KINDS.has(item)) {
      const kind = item as RelaxationStepDto['kind']
      if (!seen.has(kind)) {
        seen.add(kind)
        result.push(kind)
      }
    }
  }
  return result
}

/**
 * Normalizes any partial or persisted JSON object into a valid, complete AppSettings object.
 * Missing or out-of-range fields fall back safely to official T-0 / D-01..D-10 defaults.
 */
export function normalizeAppSettings(raw: unknown): AppSettings {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const alg =
    typeof obj.algorithm === 'object' && obj.algorithm !== null
      ? (obj.algorithm as Record<string, unknown>)
      : {}
  const weights =
    typeof alg.scoringWeights === 'object' && alg.scoringWeights !== null
      ? (alg.scoringWeights as Record<string, unknown>)
      : {}
  const period =
    typeof obj.period === 'object' && obj.period !== null
      ? (obj.period as Record<string, unknown>)
      : {}
  const relax =
    typeof obj.relaxation === 'object' && obj.relaxation !== null
      ? (obj.relaxation as Record<string, unknown>)
      : {}
  const sys =
    typeof obj.system === 'object' && obj.system !== null
      ? (obj.system as Record<string, unknown>)
      : {}
  const exp =
    typeof obj.export === 'object' && obj.export !== null
      ? (obj.export as Record<string, unknown>)
      : {}

  const maxDaysCount = clampInt(
    relax.maxDaysCount,
    DEFAULT_APP_SETTINGS.relaxation.maxDaysCount,
    SETTINGS_LIMITS.minDays,
    SETTINGS_LIMITS.maxDays,
  )
  const maxSlotsPerDay = clampInt(
    relax.maxSlotsPerDay,
    DEFAULT_APP_SETTINGS.relaxation.maxSlotsPerDay,
    SETTINGS_LIMITS.minSlotsPerDay,
    SETTINGS_LIMITS.maxSlotsPerDay,
  )
  const defaultDaysCount = clampInt(
    period.defaultDaysCount,
    DEFAULT_APP_SETTINGS.period.defaultDaysCount,
    SETTINGS_LIMITS.minDays,
    maxDaysCount,
  )
  const defaultSlotsPerDay = clampInt(
    period.defaultSlotsPerDay,
    DEFAULT_APP_SETTINGS.period.defaultSlotsPerDay,
    SETTINGS_LIMITS.minSlotsPerDay,
    maxSlotsPerDay,
  )

  const rawLabels = Array.isArray(period.slotLabels)
    ? period.slotLabels
        .filter((label): label is string => typeof label === 'string')
        .map((label) => label.trim())
        .filter((label) => label.length > 0)
        .slice(0, SETTINGS_LIMITS.maxSlotsPerDay)
    : []
  const slotLabels = rawLabels.length > 0 ? rawLabels : [...DEFAULT_APP_SETTINGS.period.slotLabels]

  const startDate =
    typeof period.startDate === 'string' && ISO_DATE.test(period.startDate.trim())
      ? period.startDate.trim()
      : null

  const pageSizeRaw =
    typeof sys.defaultPageSize === 'number' && Number.isInteger(sys.defaultPageSize)
      ? sys.defaultPageSize
      : DEFAULT_APP_SETTINGS.system.defaultPageSize
  const defaultPageSize = (SETTINGS_LIMITS.pageSizes as readonly number[]).includes(pageSizeRaw)
    ? pageSizeRaw
    : 0

  return {
    algorithm: {
      priorityOrder: normalizePriorityOrder(alg.priorityOrder),
      roomStrategy:
        typeof alg.roomStrategy === 'string' && VALID_ROOM_STRATEGIES.has(alg.roomStrategy)
          ? (alg.roomStrategy as RoomStrategy)
          : DEFAULT_APP_SETTINGS.algorithm.roomStrategy,
      courseOrdering:
        typeof alg.courseOrdering === 'string' && VALID_COURSE_ORDERINGS.has(alg.courseOrdering)
          ? (alg.courseOrdering as CourseOrderingStrategy)
          : DEFAULT_APP_SETTINGS.algorithm.courseOrdering,
      slotPreference:
        typeof alg.slotPreference === 'string' && VALID_SLOT_PREFERENCES.has(alg.slotPreference)
          ? (alg.slotPreference as SlotPreference)
          : DEFAULT_APP_SETTINGS.algorithm.slotPreference,
      scoringWeights: {
        dayBalance: clampNumber(
          weights.dayBalance,
          DEFAULT_APP_SETTINGS.algorithm.scoringWeights.dayBalance,
          SETTINGS_LIMITS.minWeight,
          SETTINGS_LIMITS.maxWeight,
        ),
        classroomUsage: clampNumber(
          weights.classroomUsage,
          DEFAULT_APP_SETTINGS.algorithm.scoringWeights.classroomUsage,
          SETTINGS_LIMITS.minWeight,
          SETTINGS_LIMITS.maxWeight,
        ),
      },
      allowMultiRoomCourses:
        typeof alg.allowMultiRoomCourses === 'boolean'
          ? alg.allowMultiRoomCourses
          : DEFAULT_APP_SETTINGS.algorithm.allowMultiRoomCourses,
    },
    period: {
      defaultDaysCount,
      defaultSlotsPerDay,
      slotLabels,
      startDate,
      skipWeekends:
        typeof period.skipWeekends === 'boolean'
          ? period.skipWeekends
          : DEFAULT_APP_SETTINGS.period.skipWeekends,
    },
    relaxation: {
      enabled:
        typeof relax.enabled === 'boolean'
          ? relax.enabled
          : DEFAULT_APP_SETTINGS.relaxation.enabled,
      maxSlotsPerDay,
      maxDaysCount,
      order: normalizeRelaxOrder(relax.order),
    },
    system: {
      schedulerTimeoutSec: clampInt(
        sys.schedulerTimeoutSec,
        DEFAULT_APP_SETTINGS.system.schedulerTimeoutSec,
        SETTINGS_LIMITS.minTimeoutSec,
        SETTINGS_LIMITS.maxTimeoutSec,
      ),
      institutionName:
        typeof sys.institutionName === 'string' && sys.institutionName.trim().length > 0
          ? sys.institutionName.trim().slice(0, 120)
          : DEFAULT_APP_SETTINGS.system.institutionName,
      examTermTitle:
        typeof sys.examTermTitle === 'string' && sys.examTermTitle.trim().length > 0
          ? sys.examTermTitle.trim().slice(0, 120)
          : DEFAULT_APP_SETTINGS.system.examTermTitle,
      defaultPageSize,
    },
    export: {
      defaultFormat:
        typeof exp.defaultFormat === 'string' && VALID_EXPORT_FORMATS.has(exp.defaultFormat)
          ? (exp.defaultFormat as ExportFormat)
          : DEFAULT_APP_SETTINGS.export.defaultFormat,
      csvDelimiter:
        exp.csvDelimiter === ';' || exp.csvDelimiter === ','
          ? exp.csvDelimiter
          : DEFAULT_APP_SETTINGS.export.csvDelimiter,
      csvIncludeBom:
        typeof exp.csvIncludeBom === 'boolean'
          ? exp.csvIncludeBom
          : DEFAULT_APP_SETTINGS.export.csvIncludeBom,
      includeSignatureColumn:
        typeof exp.includeSignatureColumn === 'boolean'
          ? exp.includeSignatureColumn
          : DEFAULT_APP_SETTINGS.export.includeSignatureColumn,
      includeStudentRostersInFullExport:
        typeof exp.includeStudentRostersInFullExport === 'boolean'
          ? exp.includeStudentRostersInFullExport
          : DEFAULT_APP_SETTINGS.export.includeStudentRostersInFullExport,
    },
  }
}

/** Converts persisted AppSettings into the pure SchedulerConfig consumed by ExamSchedulerEngine. */
export function toSchedulerConfig(settings: AppSettings): SchedulerConfig {
  return {
    daysCount: settings.period.defaultDaysCount,
    slotsPerDay: settings.period.defaultSlotsPerDay,
    slotLabels: [...settings.period.slotLabels],
    // Mandatory SRS rules SR-01 and SR-02 are never relaxed.
    maxExamsPerStudentPerDay: DEFAULT_SCHEDULER_CONFIG.maxExamsPerStudentPerDay,
    minSlotGapPerStudent: DEFAULT_SCHEDULER_CONFIG.minSlotGapPerStudent,
    relaxation: {
      maxSlotsPerDay: settings.relaxation.maxSlotsPerDay,
      maxDaysCount: settings.relaxation.maxDaysCount,
      order: settings.relaxation.enabled ? [...settings.relaxation.order] : [],
    },
    allowMultiRoomCourses: settings.algorithm.allowMultiRoomCourses,
    scoringWeights: {
      dayBalance: settings.algorithm.scoringWeights.dayBalance,
      classroomUsage: settings.algorithm.scoringWeights.classroomUsage,
    },
    priorityOrder: [...settings.algorithm.priorityOrder],
    roomStrategy: settings.algorithm.roomStrategy,
    courseOrdering: settings.algorithm.courseOrdering,
    slotPreference: settings.algorithm.slotPreference,
    allowRelaxation: settings.relaxation.enabled,
  }
}

/**
 * Formats a 0-based exam day index as a calendar date label when startDate is configured,
 * or returns null so callers keep the standard "Day N" / "N. gün" display.
 */
export function formatExamDayDate(
  dayIndex: number,
  startDate: string | null,
  skipWeekends: boolean,
  locale: 'tr' | 'en' = 'en',
): string | null {
  if (!startDate || !ISO_DATE.test(startDate)) return null
  const [year, month, day] = startDate.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (Number.isNaN(date.getTime())) return null

  let remaining = dayIndex
  // Advance start date if it falls on a weekend and skipWeekends is enabled
  if (skipWeekends) {
    while (date.getUTCDay() === 0 || date.getUTCDay() === 6) {
      date.setUTCDate(date.getUTCDate() + 1)
    }
  }
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1)
    if (!skipWeekends || (date.getUTCDay() !== 0 && date.getUTCDay() !== 6)) {
      remaining--
    }
  }
  return new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}
