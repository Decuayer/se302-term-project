import { DEFAULT_SCHEDULER_CONFIG } from '../../core/config/defaults'
import type {
  FileStatus,
  ImportFileState,
  ImportStatusMap,
  InputCategory,
  RelaxationStepDto,
  ScheduleDto,
  SchedulerProgress,
  SchedulerRunResponse,
} from '../../shared/ipcTypes'
import { importCategories } from '../content/messages'

export const demoScenarios = [
  'empty',
  'selected',
  'importing',
  'imported',
  'invalid',
  'ready',
  'scheduling',
  'generated',
  'failed',
] as const
export type DemoScenario = (typeof demoScenarios)[number]

export interface DemoFixtures {
  files: Record<InputCategory, { fileName: string; recordCount: number }>
  classroomCapacities: Readonly<Record<string, number>>
  /** Canned placements for display. These are not solver output or checked against scheduling rules. */
  schedule: ScheduleDto
}

export interface DemoState {
  importStatus: ImportStatusMap
  classroomCapacities: DemoFixtures['classroomCapacities']
  importing: boolean
  daysCount: number
  slotsPerDay: number
  progress: SchedulerProgress
  schedule: ScheduleDto | null
  lastResult: SchedulerRunResponse | null
}

export type DemoAction =
  | { type: 'load'; scenario: DemoScenario }
  | { type: 'select' | 'remove'; category: InputCategory }
  | { type: 'beginImport' | 'finishImport' | 'startSchedule' | 'cancelSchedule' }
  | { type: 'period'; daysCount: number; slotsPerDay: number }
  | { type: 'finishSchedule'; success: boolean }

export const demoPeriodLimits = DEFAULT_SCHEDULER_CONFIG.relaxation

const idle: SchedulerProgress = { phase: 'idle', percent: null, message: '' }
const generating: SchedulerProgress = { phase: 'searching', percent: 45, message: '' }

function fixtureFile(
  fixtures: DemoFixtures,
  category: InputCategory,
  status: FileStatus,
): ImportFileState {
  const { fileName, recordCount } = fixtures.files[category]
  const rejectedName = fileName.replace(/\.csv$/i, '-invalid.csv')
  return {
    category,
    status,
    filePath: status === 'missing' ? null : status === 'rejected' ? rejectedName : fileName,
    recordCount: status === 'accepted' ? recordCount : 0,
    issues:
      status === 'rejected'
        ? [
            {
              severity: 'error',
              fileName: rejectedName,
              lineNumber: 2,
              message: 'Expected a positive integer room capacity.',
            },
          ]
        : [],
  }
}

function fixtureFiles(fixtures: DemoFixtures, statusFor: (category: InputCategory) => FileStatus) {
  return Object.fromEntries(
    importCategories.map((category) => [
      category,
      fixtureFile(fixtures, category, statusFor(category)),
    ]),
  ) as ImportStatusMap
}

export function demoIsReady(state: DemoState) {
  return importCategories.every((category) => state.importStatus[category].status === 'accepted')
}

function finishSchedule(state: DemoState, fixtures: DemoFixtures, success: boolean): DemoState {
  // The controls change the displayed period around fixed example placements.
  // A short requested period expands until those placements fit.
  const schedule = success
    ? {
        ...fixtures.schedule,
        daysCount: Math.max(state.daysCount, fixtures.schedule.daysCount),
        slotsPerDay: Math.max(state.slotsPerDay, fixtures.schedule.slotsPerDay),
      }
    : null
  const relaxationsApplied: RelaxationStepDto[] = []

  if (schedule) {
    for (let slots = state.slotsPerDay + 1; slots <= schedule.slotsPerDay; slots++) {
      relaxationsApplied.push({
        kind: 'addSlotPerDay',
        daysCount: state.daysCount,
        slotsPerDay: slots,
      })
    }
    for (let days = state.daysCount + 1; days <= schedule.daysCount; days++) {
      relaxationsApplied.push({
        kind: 'addDay',
        daysCount: days,
        slotsPerDay: schedule.slotsPerDay,
      })
    }
  }

  const exampleExam = fixtures.schedule.assignments[0]
  return {
    ...state,
    progress: {
      phase: success ? 'completed' : 'failed',
      percent: success ? 100 : null,
      message: '',
    },
    schedule,
    lastResult: {
      success,
      schedule,
      relaxationsApplied,
      conflictReport:
        !success && exampleExam
          ? {
              blockedCourseIds: [exampleExam.courseId],
              affectedStudentIds: [],
              reasons: [],
            }
          : null,
      stats: schedule
        ? {
            elapsedMs: 320,
            backtrackCount: 0,
            usedDayCount: new Set(schedule.assignments.map((exam) => exam.timeSlot.dayIndex)).size,
            usedClassroomCount: new Set(schedule.assignments.map((exam) => exam.classroomId)).size,
            score: null,
          }
        : null,
      errorMessage: null,
      // Required by the IPC contract since #13; the demo has no imported student list.
      classrooms: Object.entries(fixtures.classroomCapacities).map(([classroomId, capacity]) => ({
        classroomId,
        capacity,
      })),
      studentIds: [
        ...new Set(fixtures.schedule.assignments.flatMap((exam) => exam.studentIds)),
      ].sort(),
    },
  }
}

export function createDemoState(
  fixtures: DemoFixtures,
  scenario: DemoScenario = 'empty',
): DemoState {
  const importStatus = fixtureFiles(fixtures, (category) => {
    if (scenario === 'empty') return 'missing'
    if (scenario === 'selected' || scenario === 'importing') return 'selected'
    if (scenario === 'imported') return category === 'students' ? 'accepted' : 'missing'
    if (scenario === 'invalid' && category === 'classrooms') return 'rejected'
    return 'accepted'
  })
  const state: DemoState = {
    importStatus,
    classroomCapacities: fixtures.classroomCapacities,
    importing: scenario === 'importing',
    daysCount: fixtures.schedule.daysCount,
    slotsPerDay: fixtures.schedule.slotsPerDay,
    progress: scenario === 'scheduling' ? generating : idle,
    schedule: null,
    lastResult: null,
  }

  return scenario === 'generated' || scenario === 'failed'
    ? finishSchedule(state, fixtures, scenario === 'generated')
    : state
}

function clearResult(state: DemoState): DemoState {
  return { ...state, progress: idle, schedule: null, lastResult: null }
}

export function updateDemoState(
  state: DemoState,
  action: DemoAction,
  fixtures: DemoFixtures,
): DemoState {
  switch (action.type) {
    case 'load':
      return createDemoState(fixtures, action.scenario)
    case 'select':
    case 'remove':
      if (state.importing || state.progress.phase === 'searching') return state
      return {
        ...clearResult(state),
        importStatus: {
          ...state.importStatus,
          [action.category]: fixtureFile(
            fixtures,
            action.category,
            action.type === 'select' ? 'selected' : 'missing',
          ),
        },
      }
    case 'beginImport':
      return state.progress.phase !== 'searching' &&
        Object.values(state.importStatus).some((file) => file.status === 'selected')
        ? { ...clearResult(state), importing: true }
        : state
    case 'finishImport':
      if (!state.importing) return state
      return {
        ...state,
        importing: false,
        importStatus: Object.fromEntries(
          importCategories.map((category) => [
            category,
            state.importStatus[category].status === 'selected'
              ? fixtureFile(fixtures, category, 'accepted')
              : state.importStatus[category],
          ]),
        ) as ImportStatusMap,
      }
    case 'period':
      if (state.progress.phase === 'searching') return state
      if (
        !Number.isInteger(action.daysCount) ||
        action.daysCount < 1 ||
        action.daysCount > demoPeriodLimits.maxDaysCount ||
        !Number.isInteger(action.slotsPerDay) ||
        action.slotsPerDay < 1 ||
        action.slotsPerDay > demoPeriodLimits.maxSlotsPerDay
      )
        return state
      return { ...clearResult(state), daysCount: action.daysCount, slotsPerDay: action.slotsPerDay }
    case 'startSchedule':
      return demoIsReady(state) && state.progress.phase !== 'searching'
        ? { ...clearResult(state), progress: generating }
        : state
    case 'finishSchedule':
      return state.progress.phase === 'searching'
        ? finishSchedule(state, fixtures, action.success)
        : state
    case 'cancelSchedule':
      return state.progress.phase === 'searching'
        ? { ...state, progress: { phase: 'cancelled', percent: null, message: '' } }
        : state
  }
}
