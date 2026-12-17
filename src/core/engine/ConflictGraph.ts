/**
 * @file ConflictGraph.ts
 * @module core/engine
 *
 * Responsibility: Course conflict graph. Two courses are adjacent when at least one
 * student is registered in both; the edge weight is the number of shared students.
 * The graph drives variable ordering (MRV / degree heuristic) in the engine.
 *
 * Owner: Alp Salın (CSP Engine) - D4-1
 * References: architecture.png (CSP Algorithm Pipeline), data/sampleData_AllAttendanceLists.csv
 */
import type { Course } from '../models/Course'

export class ConflictGraph {
  /** courseId -> (neighbor courseId -> number of shared students) */
  protected readonly adjacency = new Map<string, Map<string, number>>()

  constructor(protected readonly courses: Course[]) {}

  /** Builds the adjacency map from Course.enrolledStudentIds. */
  build(): void {
    this.adjacency.clear()

    // Every course is a node, even if it has no conflicts.
    for (const course of this.courses) {
      this.adjacency.set(course.courseId, new Map<string, number>())
    }

    // studentId -> courses the student is registered in
    const studentToCourseIds = new Map<string, string[]>()
    for (const course of this.courses) {
      for (const studentId of new Set(course.enrolledStudentIds)) {
        const courseIds = studentToCourseIds.get(studentId)
        if (courseIds) {
          courseIds.push(course.courseId)
        } else {
          studentToCourseIds.set(studentId, [course.courseId])
        }
      }
    }

    // Every pair of courses sharing a student gets (or increments) an edge.
    for (const courseIds of studentToCourseIds.values()) {
      for (let i = 0; i < courseIds.length; i++) {
        for (let j = i + 1; j < courseIds.length; j++) {
          this.addEdge(courseIds[i], courseIds[j])
          this.addEdge(courseIds[j], courseIds[i])
        }
      }
    }
  }

  /** Courses that share at least one student with `courseId`. */
  getNeighbors(courseId: string): string[] {
    return Array.from(this.adjacency.get(courseId)?.keys() ?? [])
  }

  /** Number of students registered in both courses (0 if not adjacent). */
  getSharedStudentCount(courseIdA: string, courseIdB: string): number {
    return this.adjacency.get(courseIdA)?.get(courseIdB) ?? 0
  }

  /** Number of conflicting courses of `courseId`. */
  getDegree(courseId: string): number {
    return this.adjacency.get(courseId)?.size ?? 0
  }

  /**
   * Courses ordered for the search:
   * - 'degreeThenSize' (default, D4-1): highest conflict degree first, then largest registeredCount
   * - 'sizeThenDegree': largest registeredCount first, then highest conflict degree
   * - 'codeAsc': course code ascending
   * Ties are broken by courseId so the order is always deterministic.
   */
  getOrderedCourses(
    strategy: 'degreeThenSize' | 'sizeThenDegree' | 'codeAsc' = 'degreeThenSize',
  ): Course[] {
    return [...this.courses].sort((a, b) => {
      if (strategy === 'codeAsc') {
        return a.courseId < b.courseId ? -1 : a.courseId > b.courseId ? 1 : 0
      }
      if (strategy === 'sizeThenDegree') {
        const sizeDiff = b.registeredCount - a.registeredCount
        if (sizeDiff !== 0) return sizeDiff
        const degreeDiff = this.getDegree(b.courseId) - this.getDegree(a.courseId)
        if (degreeDiff !== 0) return degreeDiff
        return a.courseId < b.courseId ? -1 : a.courseId > b.courseId ? 1 : 0
      }
      const degreeDiff = this.getDegree(b.courseId) - this.getDegree(a.courseId)
      if (degreeDiff !== 0) return degreeDiff
      const sizeDiff = b.registeredCount - a.registeredCount
      if (sizeDiff !== 0) return sizeDiff
      return a.courseId < b.courseId ? -1 : a.courseId > b.courseId ? 1 : 0
    })
  }

  private addEdge(from: string, to: string): void {
    const neighbors = this.adjacency.get(from)
    if (!neighbors) return
    neighbors.set(to, (neighbors.get(to) ?? 0) + 1)
  }
}
