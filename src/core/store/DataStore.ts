/**
 * @file DataStore.ts
 * @module core/store
 *
 * Responsibility: In-memory state of the imported data ("Data Store / In-Memory State"
 * in architecture.png). Holds the parsed models per input category, tracks each
 * file's status for the import screen, supports replacing or removing a file (FR-07),
 * and supports post-import in-memory editing with referential integrity checks.
 *
 * Owner: Mehmet Çağan Karataş (Data Parsing & I/O) - D2-3, D2-4
 * Consumers: Demir Cücü (IPC handlers, D1-3), Alp Salın (engine input, D4-2)
 * References: architecture.png, SRS FR-06, FR-07, FR-08
 */
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import type {
  DatasetMutation,
  DatasetSnapshotDto,
  DatasetUpdateResponse,
  ImportFileState,
  ImportIssueDto,
  ImportStatusMap,
  InputCategory,
  WorkerRunPayload,
} from '../../shared/ipcTypes'
import { Classroom } from '../models/Classroom'
import { Course } from '../models/Course'
import { Student } from '../models/Student'
import {
  COURSE_CODE,
  ROOM_ID,
  CsvParserService,
  splitLines,
  type AttendanceMap,
} from '../parser/CsvParserService'
import { ParseError } from '../parser/ParseError'
import {
  detectCategoryMismatch,
  validateCapacityFeasibility,
  validateCrossReferences,
  validateFileBasics,
} from '../parser/validation'

const CATEGORIES: readonly InputCategory[] = ['students', 'courses', 'classrooms', 'attendance']
const VALID_ID = /^[^\s,;'"[\]]+$/
const naturalCompare = new Intl.Collator('en', { numeric: true }).compare

function emptyState(category: InputCategory): ImportFileState {
  return { category, status: 'missing', filePath: null, recordCount: 0, issues: [] }
}

function assertValidId(value: string, label: string): string {
  const trimmed = value.trim()
  const valid =
    VALID_ID.test(trimmed) ||
    (label === 'Course code' && COURSE_CODE.test(trimmed)) ||
    (label === 'Classroom ID' && ROOM_ID.test(trimmed))
  if (!trimmed || !valid) {
    throw new Error(`${label} "${value}" must be a non-empty identifier in the supported format.`)
  }
  return trimmed
}

function assertValidCapacity(value: number): number {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`Classroom capacity must be a positive whole number.`)
  }
  return value
}

export class DataStore {
  private students: Student[] = []
  private courses: Course[] = []
  private classrooms: Classroom[] = []
  private attendance: AttendanceMap = new Map()
  private fileStates = new Map<InputCategory, ImportFileState>(
    CATEGORIES.map((category) => [category, emptyState(category)]),
  )
  private modifiedCategories = new Set<InputCategory>()
  private parser = new CsvParserService()

  /**
   * Parses and stores the file for one category, replacing any previous file (FR-07).
   * @returns the new state of that category, including issues for rejected files
   */
  importFile(category: InputCategory, filePath: string): ImportFileState {
    // old data is removed even if the new file is rejected
    this.clearData(category)
    this.modifiedCategories.delete(category)
    const fileName = basename(filePath)
    const reject = (issues: ImportIssueDto[]): ImportFileState => {
      this.fileStates.set(category, {
        category,
        status: 'rejected',
        filePath,
        recordCount: 0,
        issues,
      })
      return this.getStatus()[category]
    }

    const basics = validateFileBasics(filePath, category)
    if (basics.some((issue) => issue.severity === 'error')) return reject(basics)

    try {
      const lines = splitLines(readFileSync(filePath, 'utf8'))
      const mismatch = detectCategoryMismatch(lines, category, fileName)
      if (mismatch) return reject([mismatch])

      const recordCount = this.parseInto(category, filePath)
      const issues = [...basics, ...this.parser.consumeWarnings()]
      this.fileStates.set(category, { category, status: 'accepted', filePath, recordCount, issues })
    } catch (error) {
      this.clearData(category)
      this.parser.consumeWarnings()
      if (error instanceof ParseError) return reject([error.toIssue()])
      return reject([
        {
          severity: 'error',
          fileName,
          lineNumber: null,
          message: 'The file could not be read. Check that it is a valid input file.',
          code: 'UNEXPECTED_PARSE_ERROR',
        },
      ])
    }
    return this.getStatus()[category]
  }

  /** Clears one category so another file can be selected (FR-07). */
  removeFile(category: InputCategory): void {
    this.clearData(category)
    this.modifiedCategories.delete(category)
    this.fileStates.set(category, emptyState(category))
  }

  /** Status of all four categories for the import screen (FR-06). */
  getStatus(): ImportStatusMap {
    const status = Object.fromEntries(
      CATEGORIES.map((category) => {
        const state = this.fileStates.get(category) ?? emptyState(category)
        return [category, { ...state, issues: [...state.issues] }]
      }),
    ) as ImportStatusMap

    // cross-file checks when all four files are accepted
    if (CATEGORIES.every((category) => status[category].status === 'accepted')) {
      this.linkEnrollments()
      const attendance = status.attendance
      const cross = validateCrossReferences(
        this.students,
        this.courses,
        this.attendance,
        basename(attendance.filePath ?? ''),
      )
      attendance.issues.push(...cross)
      if (cross.some((issue) => issue.severity === 'error')) attendance.status = 'rejected'

      status.classrooms.issues.push(
        ...validateCapacityFeasibility(
          this.courses,
          this.classrooms,
          basename(status.classrooms.filePath ?? ''),
        ),
      )
    }
    return status
  }

  /** FR-08: scheduling may start only when all four files are accepted. */
  isReady(): boolean {
    const status = this.getStatus()
    return CATEGORIES.every((category) => status[category].status === 'accepted')
  }

  /**
   * Links students and courses using the attendance map (Course.enrolledStudentIds,
   * Student.enrolledCourseIds).
   */
  linkEnrollments(): void {
    const studentsById = new Map(this.students.map((student) => [student.studentId, student]))
    // start from scratch so linking twice does not duplicate anything
    for (const student of this.students) student.enrolledCourseIds = []
    for (const course of this.courses) {
      const studentIds = this.attendance.get(course.courseId) ?? []
      course.enrolledStudentIds = [...studentIds]
      for (const studentId of studentIds) {
        studentsById.get(studentId)?.addCourse(course.courseId)
      }
    }
  }

  /** Returns a plain, sorted snapshot of all four datasets for the post-import data editor. */
  getDatasetSnapshot(): DatasetSnapshotDto {
    this.linkEnrollments()
    return {
      studentIds: this.students.map((s) => s.studentId).sort(naturalCompare),
      courses: this.courses
        .map((c) => ({
          courseId: c.courseId,
          enrolledStudentIds: [...(this.attendance.get(c.courseId) ?? [])].sort(naturalCompare),
        }))
        .sort((a, b) => naturalCompare(a.courseId, b.courseId)),
      classrooms: this.classrooms
        .map((r) => ({ classroomId: r.classroomId, capacity: r.capacity }))
        .sort((a, b) => naturalCompare(a.classroomId, b.classroomId)),
      modifiedCategories: [...this.modifiedCategories],
    }
  }

  /**
   * Applies a validated in-memory edit to imported (or manually created) data while keeping
   * referential integrity across students, courses, classrooms and attendance lists.
   */
  mutateDataset(mutation: DatasetMutation): DatasetUpdateResponse {
    const touched = new Set<InputCategory>()

    switch (mutation.kind) {
      case 'renameStudent': {
        const oldId = mutation.oldId.trim()
        const newId = assertValidId(mutation.newId, 'Student ID')
        const idx = this.students.findIndex((s) => s.studentId === oldId)
        if (idx === -1) throw new Error(`Student "${oldId}" was not found.`)
        if (oldId !== newId && this.students.some((s) => s.studentId === newId)) {
          throw new Error(`Student "${newId}" already exists.`)
        }
        if (oldId !== newId) {
          this.students[idx] = new Student(newId)
          let attendanceChanged = false
          for (const [courseId, list] of this.attendance.entries()) {
            if (list.includes(oldId)) {
              this.attendance.set(courseId, [
                ...new Set(list.map((sid) => (sid === oldId ? newId : sid))),
              ])
              attendanceChanged = true
            }
          }
          touched.add('students')
          if (attendanceChanged) touched.add('attendance')
        }
        break
      }
      case 'deleteStudent': {
        const id = mutation.studentId.trim()
        const before = this.students.length
        this.students = this.students.filter((s) => s.studentId !== id)
        if (this.students.length === before) throw new Error(`Student "${id}" was not found.`)
        let attendanceChanged = false
        for (const [courseId, list] of this.attendance.entries()) {
          const filtered = list.filter((sid) => sid !== id)
          if (filtered.length !== list.length) {
            this.attendance.set(courseId, filtered)
            attendanceChanged = true
          }
        }
        touched.add('students')
        if (attendanceChanged) touched.add('attendance')
        break
      }
      case 'renameCourse': {
        const oldId = mutation.oldId.trim()
        const newId = assertValidId(mutation.newId, 'Course code')
        const idx = this.courses.findIndex((c) => c.courseId === oldId)
        if (idx === -1) throw new Error(`Course "${oldId}" was not found.`)
        if (oldId !== newId && this.courses.some((c) => c.courseId === newId)) {
          throw new Error(`Course "${newId}" already exists.`)
        }
        if (oldId !== newId) {
          const existingStudents = this.attendance.get(oldId)
          this.courses[idx] = new Course(
            newId,
            newId,
            existingStudents ? [...existingStudents] : [],
          )
          if (existingStudents !== undefined) {
            this.attendance.delete(oldId)
            this.attendance.set(newId, [...existingStudents])
            touched.add('attendance')
          }
          touched.add('courses')
        }
        break
      }
      case 'deleteCourse': {
        const id = mutation.courseId.trim()
        const before = this.courses.length
        this.courses = this.courses.filter((c) => c.courseId !== id)
        if (this.courses.length === before) throw new Error(`Course "${id}" was not found.`)
        if (this.attendance.delete(id)) touched.add('attendance')
        touched.add('courses')
        break
      }
      case 'addClassroom': {
        const id = assertValidId(mutation.classroomId, 'Classroom ID')
        const cap = assertValidCapacity(mutation.capacity)
        if (this.classrooms.some((r) => r.classroomId === id)) {
          throw new Error(`Classroom "${id}" already exists.`)
        }
        this.classrooms.push(new Classroom(id, cap))
        touched.add('classrooms')
        break
      }
      case 'updateClassroom': {
        const oldId = mutation.oldId.trim()
        const newId = assertValidId(mutation.classroomId, 'Classroom ID')
        const cap = assertValidCapacity(mutation.capacity)
        const idx = this.classrooms.findIndex((r) => r.classroomId === oldId)
        if (idx === -1) throw new Error(`Classroom "${oldId}" was not found.`)
        if (oldId !== newId && this.classrooms.some((r) => r.classroomId === newId)) {
          throw new Error(`Classroom "${newId}" already exists.`)
        }
        this.classrooms[idx] = new Classroom(newId, cap)
        touched.add('classrooms')
        break
      }
      case 'deleteClassroom': {
        const id = mutation.classroomId.trim()
        const before = this.classrooms.length
        this.classrooms = this.classrooms.filter((r) => r.classroomId !== id)
        if (this.classrooms.length === before) throw new Error(`Classroom "${id}" was not found.`)
        touched.add('classrooms')
        break
      }
      case 'addCourse':
      case 'setCourseStudents': {
        const adding = mutation.kind === 'addCourse'
        const courseId = adding
          ? assertValidId(mutation.courseId, 'Course code')
          : mutation.courseId.trim()
        const exists = this.courses.some((c) => c.courseId === courseId)
        if (adding && exists) throw new Error('Course "' + courseId + '" already exists.')
        if (!adding && !exists) {
          throw new Error(`Course "${courseId}" was not found.`)
        }
        const knownStudents = new Set(this.students.map((s) => s.studentId))
        const cleanIds: string[] = []
        const seen = new Set<string>()
        for (const rawId of mutation.studentIds ?? []) {
          const sid = rawId.trim()
          if (!sid || seen.has(sid)) continue
          if (!knownStudents.has(sid)) {
            throw new Error(`Student "${sid}" does not exist in the students list.`)
          }
          seen.add(sid)
          cleanIds.push(sid)
        }
        if (adding) {
          this.courses.push(new Course(courseId, courseId, []))
          touched.add('courses')
          if (!cleanIds.length) break
        }
        if (cleanIds.length === 0) {
          this.attendance.delete(courseId)
        } else {
          this.attendance.set(courseId, cleanIds)
        }
        touched.add('attendance')
        break
      }
      case 'addStudent':
      case 'setStudentCourses': {
        const adding = mutation.kind === 'addStudent'
        const studentId = adding
          ? assertValidId(mutation.studentId, 'Student ID')
          : mutation.studentId.trim()
        const exists = this.students.some((s) => s.studentId === studentId)
        if (adding && exists) throw new Error('Student "' + studentId + '" already exists.')
        if (!adding && !exists) {
          throw new Error(`Student "${studentId}" was not found.`)
        }
        const knownCourses = new Set(this.courses.map((c) => c.courseId))
        const targetCourses = new Set<string>()
        for (const rawCourse of mutation.courseIds ?? []) {
          const cid = rawCourse.trim()
          if (!cid) continue
          if (!knownCourses.has(cid)) {
            throw new Error(`Course "${cid}" does not exist in the courses list.`)
          }
          targetCourses.add(cid)
        }
        if (adding) {
          this.students.push(new Student(studentId))
          touched.add('students')
          if (!targetCourses.size) break
        }
        for (const course of this.courses) {
          const current = this.attendance.get(course.courseId) ?? []
          const hasStudent = current.includes(studentId)
          const shouldHave = targetCourses.has(course.courseId)
          if (shouldHave && !hasStudent) {
            this.attendance.set(course.courseId, [...current, studentId])
          } else if (!shouldHave && hasStudent) {
            const next = current.filter((sid) => sid !== studentId)
            if (next.length === 0) this.attendance.delete(course.courseId)
            else this.attendance.set(course.courseId, next)
          }
        }
        touched.add('attendance')
        break
      }
    }

    for (const category of touched) {
      this.modifiedCategories.add(category)
      this.syncCategoryState(category)
    }
    this.linkEnrollments()

    return {
      status: this.getStatus(),
      dataset: this.getDatasetSnapshot(),
    }
  }

  /**
   * Serializes the current in-memory datasets back into standard SRS input CSV files so
   * edits made inside the app can be saved and re-imported later.
   */
  serializeToCsvFiles(): Record<InputCategory, { fileName: string; content: string }> {
    const snap = this.getDatasetSnapshot()
    const studentsLines = ['ALL OF THE STUDENTS IN THE SYSTEM', ...snap.studentIds]
    const coursesLines = [
      'ALL OF THE COURSES IN THE SYSTEM',
      ...snap.courses.map((c) => c.courseId),
    ]
    const classroomsLines = [
      'ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM',
      ...snap.classrooms.map((r) => `${r.classroomId};${r.capacity}`),
    ]
    const attendanceBlocks = snap.courses
      .filter((c) => c.enrolledStudentIds.length > 0)
      .map((c) => `${c.courseId}\r\n[${c.enrolledStudentIds.map((id) => `'${id}'`).join(', ')}]`)

    return {
      students: {
        fileName: 'AllStudents.csv',
        content: `${studentsLines.join('\r\n')}\r\n`,
      },
      courses: {
        fileName: 'AllCourses.csv',
        content: `${coursesLines.join('\r\n')}\r\n`,
      },
      classrooms: {
        fileName: 'AllClassroomsAndTheirCapacities.csv',
        content: `${classroomsLines.join('\r\n')}\r\n`,
      },
      attendance: {
        fileName: 'AllAttendanceLists.csv',
        content: attendanceBlocks.length > 0 ? `${attendanceBlocks.join('\r\n\r\n')}\r\n` : '',
      },
    }
  }

  /** Builds the serializable input sent to the scheduler worker (D1-4). */
  toWorkerPayload(daysCount: number, slotsPerDay: number): WorkerRunPayload {
    this.linkEnrollments()
    return {
      // every student from the students file, also the ones without exams
      studentIds: this.students.map((student) => student.studentId),
      courses: this.courses.map((course) => ({
        courseId: course.courseId,
        enrolledStudentIds: [...course.enrolledStudentIds],
      })),
      classrooms: this.classrooms.map((room) => ({
        classroomId: room.classroomId,
        capacity: room.capacity,
      })),
      daysCount,
      slotsPerDay,
    }
  }

  private syncCategoryState(category: InputCategory): void {
    const prev = this.fileStates.get(category) ?? emptyState(category)
    const count =
      category === 'students'
        ? this.students.length
        : category === 'courses'
          ? this.courses.length
          : category === 'classrooms'
            ? this.classrooms.length
            : this.attendance.size
    if (count === 0 && prev.filePath === null) {
      this.fileStates.set(category, emptyState(category))
      return
    }
    this.fileStates.set(category, {
      category,
      status: count > 0 ? 'accepted' : 'missing',
      filePath: prev.filePath ?? `edited-${category}.csv`,
      recordCount: count,
      issues: [],
    })
  }

  private parseInto(category: InputCategory, filePath: string): number {
    switch (category) {
      case 'students':
        this.students = this.parser.parseStudents(filePath)
        return this.students.length
      case 'courses':
        this.courses = this.parser.parseCourses(filePath)
        return this.courses.length
      case 'classrooms':
        this.classrooms = this.parser.parseClassrooms(filePath)
        return this.classrooms.length
      case 'attendance':
        this.attendance = this.parser.parseAttendance(filePath)
        return this.attendance.size
    }
  }

  private clearData(category: InputCategory): void {
    if (category === 'students') this.students = []
    if (category === 'courses') this.courses = []
    if (category === 'classrooms') this.classrooms = []
    if (category === 'attendance') this.attendance = new Map()
  }

  getStudents(): Student[] {
    return this.students
  }

  getCourses(): Course[] {
    return this.courses
  }

  getClassrooms(): Classroom[] {
    return this.classrooms
  }

  getAttendance(): AttendanceMap {
    return this.attendance
  }
}
