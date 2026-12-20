/**
 * Student search over every imported student (D6-1, #19, D-07): the list, the partial match,
 * the "no exams" state in the view, and a run on the real sample data.
 */
import { resolve } from 'node:path'
import { createElement, type ComponentType, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DataStore } from '../../../src/core/store/DataStore'
import { toSchedulerRunResponse } from '../../../src/main/ipc/scheduleMapping'
import { handleRunRequest } from '../../../src/main/workers/schedulerWorker'
import {
  filterStudentIds,
  indexStudentExams,
  listStudentIds,
} from '../../../src/renderer/lib/studentSchedule'
import { useAppStore } from '../../../src/renderer/store/useAppStore'
import type {
  ScheduleDto,
  SchedulerRunResponse,
  WorkerResponse,
  WorkerRunPayload,
} from '../../../src/shared/ipcTypes'
import { SAMPLE_FILES } from '../../helpers/sampleData'

const compare = new Intl.Collator('en', { numeric: true }).compare

// The root tsconfig has no JSX setting, so the .tsx modules are loaded by path at run time.
const RENDERER = resolve(__dirname, '../../../src/renderer')
let StudentsPage: ComponentType
let DemoProvider: ComponentType<{ children: ReactNode }>

beforeAll(async () => {
  StudentsPage = (
    (await import(resolve(RENDERER, 'pages/students.tsx'))) as { default: ComponentType }
  ).default
  ;({ DemoProvider } = (await import(resolve(RENDERER, 'demo/DemoProvider.tsx'))) as {
    DemoProvider: typeof DemoProvider
  })
})

/** The real path: the four sample files → DataStore → worker → main-process response. */
function runSample(): SchedulerRunResponse {
  const store = new DataStore()
  store.importFile('students', SAMPLE_FILES.students)
  store.importFile('courses', SAMPLE_FILES.courses)
  store.importFile('classrooms', SAMPLE_FILES.classrooms)
  store.importFile('attendance', SAMPLE_FILES.attendance)
  const payload: WorkerRunPayload = store.toWorkerPayload(5, 4)
  const messages: WorkerResponse[] = []
  handleRunRequest(payload, (message) => messages.push(message))
  const last = messages.at(-1)
  if (last?.type !== 'result') throw new Error(`The run did not finish: ${JSON.stringify(last)}`)
  return toSchedulerRunResponse(last.payload, payload)
}

// A static render reads the store's initial state (the server snapshot of zustand), not the
// current state. The tests therefore put their result into that object and restore it after.
const initialState = useAppStore.getInitialState()
const { lastResult: initialResult, schedule: initialSchedule } = initialState
afterAll(() => {
  Object.assign(initialState, { lastResult: initialResult, schedule: initialSchedule })
})

/** The Students page with this result in the store, in the default language (TR). */
function renderStudents(result: SchedulerRunResponse): string {
  Object.assign(initialState, { lastResult: result, schedule: result.schedule })
  return renderToStaticMarkup(
    createElement(DemoProvider, { children: createElement(StudentsPage) }),
  )
}

function resultWith(schedule: ScheduleDto, studentIds: string[]): SchedulerRunResponse {
  return {
    success: true,
    schedule,
    relaxationsApplied: [],
    conflictReport: null,
    stats: null,
    errorMessage: null,
    classrooms: [{ classroomId: 'R1', capacity: 40 }],
    studentIds,
  }
}

const smallSchedule: ScheduleDto = {
  daysCount: 2,
  slotsPerDay: 4,
  assignments: [
    {
      courseId: 'CourseCode_01',
      classroomId: 'R1',
      timeSlot: { dayIndex: 0, slotIndex: 0, timeLabel: '09:00–11:00' },
      studentIds: ['Std_ID_002'],
    },
    {
      courseId: 'CourseCode_02',
      classroomId: 'R1',
      timeSlot: { dayIndex: 1, slotIndex: 2, timeLabel: '14:00–16:00' },
      studentIds: ['Std_ID_002', 'Std_ID_003'],
    },
    {
      courseId: 'CourseCode_03',
      classroomId: 'R1',
      timeSlot: { dayIndex: 0, slotIndex: 2, timeLabel: '14:00–16:00' },
      studentIds: ['Std_ID_003'],
    },
  ],
}

describe('student search list (D6-1, #19)', () => {
  it('sorts IDs in natural order', () => {
    const ids = listStudentIds(['S10', 'S2', 'S1'], new Map(), compare)
    expect(ids).toEqual(['S1', 'S2', 'S10'])
  })

  it('falls back to the scheduled students for a result without studentIds', () => {
    const byStudent = indexStudentExams(smallSchedule)
    expect(listStudentIds([], byStudent, compare)).toEqual(['Std_ID_002', 'Std_ID_003'])
  })

  it('finds partial matches, ignoring case and spaces', () => {
    const ids = ['Std_ID_017', 'Std_ID_170', 'Std_ID_007', 'Std_ID_117']
    expect(filterStudentIds(ids, '017')).toEqual(['Std_ID_017'])
    expect(filterStudentIds(ids, ' std_id_17 ')).toEqual(['Std_ID_170'])
    expect(filterStudentIds(ids, '17')).toEqual(['Std_ID_017', 'Std_ID_170', 'Std_ID_117'])
    expect(filterStudentIds(ids, '')).toEqual(ids)
  })
})

describe('Students page with every imported student (D6-1, #19)', () => {
  it.each(['Std_ID_001', 'Std_ID_002'])('does not automatically select %s', (id) => {
    const html = renderStudents(resultWith(smallSchedule, [id, 'Std_ID_003']))
    expect(html).toContain('id="student-search"')
    expect(html).not.toContain('id="student-id"')
    expect(html).not.toContain('CourseCode_')
    expect(html).not.toContain('id="student-timetable"')
    expect(html).not.toContain(id)
    expect(html).toContain('Tüm Öğrencileri Aktar')
  })
})

describe('student search on the real sample data (D6-1, #19, D-07)', () => {
  const result = runSample()
  const byStudent = indexStudentExams(result.schedule)
  const ids = listStudentIds(result.studentIds, byStudent, compare)

  it('lists all 250 imported students once, in natural order', () => {
    expect(result.success).toBe(true)
    expect(ids).toHaveLength(250)
    expect(new Set(ids).size).toBe(250)
    expect(ids.slice(0, 3)).toEqual(['Std_ID_001', 'Std_ID_002', 'Std_ID_003'])
    expect(ids.at(-1)).toBe('Std_ID_250')
  })

  it('includes the 11 students without exams, such as Std_ID_013', () => {
    const withoutExams = ids.filter((id) => !byStudent.has(id))
    expect(byStudent.size).toBe(239)
    expect(withoutExams).toHaveLength(11)
    expect(withoutExams).toContain('Std_ID_013')
    expect(filterStudentIds(ids, '013')).toEqual(['Std_ID_013'])
  })
})
