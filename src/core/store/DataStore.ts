/**
 * @file DataStore.ts
 * @module core/store
 *
 * Responsibility: In-memory state of the imported data ("Data Store / In-Memory State"
 * in architecture.png). Holds the parsed models per input category, tracks each
 * file's status for the import screen, and supports replacing or removing a file
 * before generating the schedule (FR-07).
 *
 * Owner: Mehmet Çağan Karataş (Data Parsing & I/O) - D2-3, D2-4
 * Consumers: Demir Cücü (IPC handlers, D1-3), Alp Salın (engine input, D4-2)
 * References: architecture.png, SRS FR-06, FR-07, FR-08
 */
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import type {
  ImportFileState,
  ImportIssueDto,
  ImportStatusMap,
  InputCategory,
  WorkerRunPayload,
} from '../../shared/ipcTypes'
import type { Classroom } from '../models/Classroom'
import type { Course } from '../models/Course'
import type { Student } from '../models/Student'
import { CsvParserService, splitLines, type AttendanceMap } from '../parser/CsvParserService'
import { ParseError } from '../parser/ParseError'
import {
  detectCategoryMismatch,
  validateCapacityFeasibility,
  validateCrossReferences,
  validateFileBasics,
} from '../parser/validation'

const CATEGORIES: readonly InputCategory[] = ['students', 'courses', 'classrooms', 'attendance']

function emptyState(category: InputCategory): ImportFileState {
  return { category, status: 'missing', filePath: null, recordCount: 0, issues: [] }
}

export class DataStore {
  private students: Student[] = []
  private courses: Course[] = []
  private classrooms: Classroom[] = []
  private attendance: AttendanceMap = new Map()
  private fileStates = new Map<InputCategory, ImportFileState>(
    CATEGORIES.map((category) => [category, emptyState(category)]),
  )
  private parser = new CsvParserService()

  /**
   * Parses and stores the file for one category, replacing any previous file (FR-07).
   * @returns the new state of that category, including issues for rejected files
   */
  importFile(category: InputCategory, filePath: string): ImportFileState {
    // old data is removed even if the new file is rejected
    this.clearData(category)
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
        },
      ])
    }
    return this.getStatus()[category]
  }

  /** Clears one category so another file can be selected (FR-07). */
  removeFile(category: InputCategory): void {
    this.clearData(category)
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
