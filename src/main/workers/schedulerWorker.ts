/**
 * @file schedulerWorker.ts
 * @module main/workers
 *
 * Responsibility: Worker-thread entry point. Rebuilds the domain models from the
 * serializable payload, runs ExamSchedulerEngine and posts progress and the final
 * result back to the main process as WorkerResponse messages.
 * Bundled as a separate webpack entry (see nextron.config.ts).
 *
 * Imports only src/core, src/shared and Node built-ins: no Electron, no file access.
 *
 * Owner: Demir Cücü (thread wiring, D1-4); Alp Salın (engine invocation, D4-2)
 * References: architecture.png (Worker Thread: CSP Solver Engine), SRS NFR-02
 */
import { parentPort } from 'node:worker_threads'
import { toConflictReportDto } from '../../core/constraints/ConflictReport'
import { ExamSchedulerEngine } from '../../core/engine/ExamSchedulerEngine'
import { Classroom } from '../../core/models/Classroom'
import { Course } from '../../core/models/Course'
import type { ScheduleResult } from '../../core/models/ScheduleResult'
import { Student } from '../../core/models/Student'
import { NotImplementedError } from '../../shared/errors'
import type {
  IpcError,
  WorkerRequest,
  WorkerResponse,
  WorkerRunPayload,
  WorkerRunResult,
} from '../../shared/ipcTypes'

let cancelRequested = false

/** Passed to ExamSchedulerEngine as `isCancelled`. */
export const isCancelRequested = (): boolean => cancelRequested

/** Rebuilds Student, Course and Classroom instances from the plain payload. */
export function buildModels(payload: WorkerRunPayload): {
  students: Student[]
  courses: Course[]
  classrooms: Classroom[]
} {
  const coursesByStudent = new Map<string, string[]>()
  for (const course of payload.courses) {
    for (const studentId of course.enrolledStudentIds) {
      const list = coursesByStudent.get(studentId) ?? []
      list.push(course.courseId)
      coursesByStudent.set(studentId, list)
    }
  }
  return {
    students: payload.studentIds.map((id) => new Student(id, coursesByStudent.get(id) ?? [])),
    courses: payload.courses.map(
      (course) => new Course(course.courseId, course.courseId, [...course.enrolledStudentIds]),
    ),
    classrooms: payload.classrooms.map((room) => new Classroom(room.classroomId, room.capacity)),
  }
}

/** Converts the engine result to the plain DTO that crosses the thread and IPC boundary. */
export function toRunResponse(result: ScheduleResult): WorkerRunResult {
  return {
    success: result.success,
    schedule: result.schedule ? result.schedule.toDto() : null,
    relaxationsApplied: result.relaxationsApplied.map((step) => ({ ...step })),
    conflictReport: result.conflictReport ? toConflictReportDto(result.conflictReport) : null,
    stats: { ...result.stats },
    errorMessage: result.success ? null : 'No valid schedule could be generated.',
  }
}

/** Maps anything the engine throws to a coded error the user can understand. */
export function toWorkerError(error: unknown): IpcError {
  if (error instanceof NotImplementedError) {
    return {
      code: 'ENGINE_ERROR',
      message: `The scheduling engine is not available yet (task ${error.taskId}).`,
    }
  }
  const detail = error instanceof Error && error.message ? ` (${error.message})` : ''
  return { code: 'ENGINE_ERROR', message: `The scheduling engine stopped with an error${detail}.` }
}

/**
 * Runs the engine for one payload and posts the result.
 * Never throws: every failure is posted as an `error` message.
 * @param post sends a WorkerResponse to the main process
 */
export function handleRunRequest(
  payload: WorkerRunPayload,
  post: (message: WorkerResponse) => void,
): void {
  try {
    post({
      type: 'progress',
      payload: { phase: 'preparing', percent: 0, message: 'Starting the scheduler…' },
    })
    const { students, courses, classrooms } = buildModels(payload)
    const engine = new ExamSchedulerEngine({
      students,
      courses,
      classrooms,
      daysCount: payload.daysCount,
      slotsPerDay: payload.slotsPerDay,
      config: payload.config,
      onProgress: (progress) => post({ type: 'progress', payload: progress }),
      isCancelled: isCancelRequested,
    })
    post({
      type: 'progress',
      payload: { phase: 'searching', percent: null, message: 'Searching for a valid schedule…' },
    })
    const response = toRunResponse(engine.generateSchedule())
    post({
      type: 'progress',
      payload: { phase: 'completed', percent: 100, message: 'Scheduler finished.' },
    })
    post({ type: 'result', payload: response })
  } catch (error) {
    post({ type: 'error', payload: toWorkerError(error) })
  }
}

parentPort?.on('message', (message: WorkerRequest) => {
  if (message.type === 'cancel') {
    cancelRequested = true
    return
  }
  cancelRequested = false
  handleRunRequest(message.payload, (response) => parentPort?.postMessage(response))
})
