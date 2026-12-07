/**
 * @file ipcTypes.ts
 * @module shared
 *
 * Responsibility: Type-only contract between the renderer (Next.js), the preload
 * bridge and the Electron main process. Everything that crosses the IPC boundary
 * is a plain, serializable DTO; domain classes (src/core/models) never cross it.
 * This file must contain types only so it can be imported with `import type`
 * from the preload script and the renderer without bundling issues.
 *
 * Owner: Demir Cücü (Electron Platform & IPC) - D1-3
 * Consumers: Mehmet Çağan Karataş (import/export), Kutluay Aydın & Utku Durmaz (views)
 * References: architecture.png (Security & IPC Layer), SRS FR-05..FR-13
 */

// ---------------------------------------------------------------------------
// Import (FR-01..FR-07)
// ---------------------------------------------------------------------------

/** The four input files described in SRS Section 5. */
export type InputCategory = 'students' | 'courses' | 'classrooms' | 'attendance'

/** File state shown on each import card (FR-06). */
export type FileStatus = 'missing' | 'selected' | 'accepted' | 'rejected'

/** A single readable problem found while importing a file (NFR-03). */
export interface ImportIssueDto {
  severity: 'error' | 'warning'
  fileName: string
  /** 1-based line number, or null when the issue concerns the whole file. */
  lineNumber: number | null
  message: string
}

/** Current state of one input category. */
export interface ImportFileState {
  category: InputCategory
  status: FileStatus
  filePath: string | null
  /** Number of records read (students, courses, classrooms or course lists). */
  recordCount: number
  issues: ImportIssueDto[]
}

export type ImportStatusMap = Record<InputCategory, ImportFileState>

export interface ImportFileRequest {
  category: InputCategory
  filePath: string
}

// ---------------------------------------------------------------------------
// Scheduling (FR-08, FR-09, SR-01..SR-08)
// ---------------------------------------------------------------------------

export interface SchedulerRunRequest {
  daysCount: number
  slotsPerDay: number
}

export type SchedulerPhase =
  | 'idle'
  | 'preparing'
  | 'searching'
  | 'relaxing'
  | 'optimizing'
  | 'completed'
  | 'failed'
  | 'cancelled'

/** Payload of the `scheduler:progress` channel. */
export interface SchedulerProgress {
  phase: SchedulerPhase
  /** 0-100, or null when progress cannot be estimated. */
  percent: number | null
  message: string
}

export interface TimeSlotDto {
  dayIndex: number
  slotIndex: number
  timeLabel: string
}

export interface ExamAssignmentDto {
  courseId: string
  classroomId: string
  timeSlot: TimeSlotDto
  studentIds: string[]
}

export interface ScheduleDto {
  daysCount: number
  slotsPerDay: number
  assignments: ExamAssignmentDto[]
}

export interface RelaxationStepDto {
  kind: 'addSlotPerDay' | 'addDay'
  daysCount: number
  slotsPerDay: number
}

/** A classroom and its number of seats, as imported (FR-03, FR-12, SR-03). */
export interface ClassroomDto {
  classroomId: string
  capacity: number
}

export interface ConflictReportDto {
  /** Courses that could not be placed. */
  blockedCourseIds: string[]
  /** Students involved in the blocking conflicts. */
  affectedStudentIds: string[]
  /** Human-readable explanation per blocked course. */
  reasons: { courseId: string; rule: string; detail: string }[]
}

export interface ScheduleStatsDto {
  elapsedMs: number
  backtrackCount: number
  usedClassroomCount: number
  usedDayCount: number
  score: number | null
}

/** Response of the `scheduler:run` channel. */
export interface SchedulerRunResponse {
  success: boolean
  schedule: ScheduleDto | null
  relaxationsApplied: RelaxationStepDto[]
  conflictReport: ConflictReportDto | null
  stats: ScheduleStatsDto | null
  errorMessage: string | null
  /**
   * Every imported classroom with its capacity, including rooms without exams, so the
   * classroom view can show "students / capacity" (FR-12, issue #13).
   */
  classrooms: ClassroomDto[]
  /**
   * Every imported student ID, including students without exams, so the student view can
   * find all of them (FR-10, issue #13).
   */
  studentIds: string[]
}

/**
 * The part of SchedulerRunResponse that the worker produces. The main process adds the
 * imported classrooms and student IDs (see src/main/ipc/scheduleMapping.ts).
 */
export type WorkerRunResult = Omit<SchedulerRunResponse, 'classrooms' | 'studentIds'>

// ---------------------------------------------------------------------------
// Export (D2-5, D2-6)
// ---------------------------------------------------------------------------

export type ExportFormat = 'csv' | 'xlsx' | 'pdf'

export interface ExportResult {
  saved: boolean
  filePath: string | null
}

// ---------------------------------------------------------------------------
// Menu events (D1-2)
// ---------------------------------------------------------------------------

export type MenuCommand = 'open-import' | 'open-help' | 'open-about'

// ---------------------------------------------------------------------------
// Results and errors across IPC (D1-3)
// ---------------------------------------------------------------------------

/**
 * Stable error codes returned by every `window.api` call (NFR-03). Electron strips custom
 * error properties from rejected invokes, so failures are returned as values instead.
 */
export type IpcErrorCode =
  /** The request payload has the wrong type, shape or size. */
  | 'INVALID_INPUT'
  /** The call did not come from the application's own window. */
  | 'FORBIDDEN'
  /** Required input files are not loaded yet (FR-08). */
  | 'NOT_READY'
  /** A scheduling run is already in progress. */
  | 'BUSY'
  /** The feature behind this call is not implemented yet (skeleton stub). */
  | 'NOT_IMPLEMENTED'
  /** An input file could not be imported. */
  | 'IMPORT_FAILED'
  /** The scheduling engine reported an error. */
  | 'ENGINE_ERROR'
  /** The run was cancelled by the user. */
  | 'CANCELLED'
  /** The run exceeded its time limit. */
  | 'TIMEOUT'
  /** The worker thread stopped unexpectedly. */
  | 'WORKER_CRASHED'
  /** Any other unexpected failure. */
  | 'INTERNAL_ERROR'

export interface IpcError {
  code: IpcErrorCode
  /** Message that can be shown to the user as is. */
  message: string
}

/** Return value of every invoke call on `window.api`. */
export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: IpcError }

// ---------------------------------------------------------------------------
// API exposed on `window.api` by the preload script (D1-3)
// ---------------------------------------------------------------------------

export type Unsubscribe = () => void

/** Minimal shape of a DOM `File`, so this module also compiles without DOM typings. */
export interface DroppedFile {
  readonly name: string
  readonly size: number
}

export interface ElectronApi {
  importFile(request: ImportFileRequest): Promise<IpcResult<ImportFileState>>
  removeFile(category: InputCategory): Promise<IpcResult<ImportStatusMap>>
  getImportStatus(): Promise<IpcResult<ImportStatusMap>>
  runScheduler(request: SchedulerRunRequest): Promise<IpcResult<SchedulerRunResponse>>
  cancelScheduler(): Promise<IpcResult<null>>
  onSchedulerProgress(callback: (progress: SchedulerProgress) => void): Unsubscribe
  exportSchedule(format: ExportFormat): Promise<IpcResult<ExportResult>>
  onMenuCommand(callback: (command: MenuCommand) => void): Unsubscribe
  /**
   * Absolute path of a file chosen in an <input type="file"> or dropped on the page
   * (webUtils.getPathForFile; `File.path` no longer exists). Returns '' when the file has
   * no path on disk.
   */
  getPathForFile(file: DroppedFile): string
}

// ---------------------------------------------------------------------------
// IPC channel contract (D1-3). The channel name constants live in
// src/main/ipc/channels.ts (runtime values); this map types each channel's payloads and
// is checked against those constants at compile time.
// ---------------------------------------------------------------------------

/** Invoke channels (renderer -> main, ipcRenderer.invoke / ipcMain.handle). */
export interface IpcInvokeContract {
  'data:import-file': { args: [request: ImportFileRequest]; result: IpcResult<ImportFileState> }
  'data:remove-file': { args: [category: InputCategory]; result: IpcResult<ImportStatusMap> }
  'data:get-status': { args: []; result: IpcResult<ImportStatusMap> }
  'scheduler:run': { args: [request: SchedulerRunRequest]; result: IpcResult<SchedulerRunResponse> }
  'scheduler:cancel': { args: []; result: IpcResult<null> }
  'export:schedule': { args: [format: ExportFormat]; result: IpcResult<ExportResult> }
}

/** Event channels (main -> renderer, webContents.send / ipcRenderer.on). */
export interface IpcEventContract {
  'scheduler:progress': SchedulerProgress
  'menu:command': MenuCommand
}

export type IpcInvokeChannel = keyof IpcInvokeContract
export type IpcEventChannel = keyof IpcEventContract

// ---------------------------------------------------------------------------
// Main process <-> worker thread messages (D1-4)
// ---------------------------------------------------------------------------

export type WorkerRequest = { type: 'run'; payload: WorkerRunPayload } | { type: 'cancel' }

/** Raw domain input handed to the worker; built from the DataStore. */
export interface WorkerRunPayload {
  studentIds: string[]
  courses: { courseId: string; enrolledStudentIds: string[] }[]
  classrooms: ClassroomDto[]
  daysCount: number
  slotsPerDay: number
}

/** Messages posted by the scheduler worker; the only shapes the worker manager accepts. */
export type WorkerResponse =
  | { type: 'progress'; payload: SchedulerProgress }
  | { type: 'result'; payload: WorkerRunResult }
  | { type: 'error'; payload: IpcError }
