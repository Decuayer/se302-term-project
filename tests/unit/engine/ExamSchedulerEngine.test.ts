/**
 * Unit tests for the scheduling engine.
 * Owner: Alp Salın - D4-1, D4-2, D4-3, D4-4, D4-5
 * Replace each it.todo with a real test when the task is implemented.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ConflictGraph } from '../../../src/core/engine/ConflictGraph'
import { Course } from '../../../src/core/models/Course'
import { SAMPLE_COUNTS, SAMPLE_FILES } from '../../helpers/sampleData'

/**
 * Minimal reader for the sample attendance file (course code line, then a bracketed student
 * list). The real parser is D2-3; this keeps the D4-1 test independent of it.
 */
function readSampleAttendance(): Course[] {
  const lines = readFileSync(SAMPLE_FILES.attendance, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  const courses: Course[] = []
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const studentIds = [...lines[i + 1].matchAll(/'([^']+)'/g)].map((m) => m[1])
    courses.push(new Course(lines[i], lines[i], studentIds))
  }
  return courses
}

describe('ConflictGraph [D4-1]', () => {
  it('builds a 20-node graph from the sample attendance data', () => {
    const courses = readSampleAttendance()
    const graph = new ConflictGraph(courses)
    graph.build()

    expect(courses).toHaveLength(SAMPLE_COUNTS.courses)
    for (const course of courses) {
      // every course is a node; neighbors are other sample courses, never itself
      const neighbors = graph.getNeighbors(course.courseId)
      expect(neighbors).not.toContain(course.courseId)
      expect(graph.getDegree(course.courseId)).toBe(neighbors.length)
      for (const other of neighbors) {
        const shared = course.enrolledStudentIds.filter((id) =>
          courses.find((c) => c.courseId === other)!.enrolledStudentIds.includes(id),
        ).length
        expect(shared).toBeGreaterThan(0)
        expect(graph.getSharedStudentCount(course.courseId, other)).toBe(shared)
        expect(graph.getSharedStudentCount(other, course.courseId)).toBe(shared)
      }
    }
  })

  it('has exactly the 20 sample courses as nodes and an edge for every pair sharing a student', () => {
    const courses = readSampleAttendance()
    const graph = new ConflictGraph(courses)
    graph.build()

    const ordered = graph.getOrderedCourses().map((c) => c.courseId)
    expect(new Set(ordered).size).toBe(SAMPLE_COUNTS.courses)
    expect([...ordered].sort()).toEqual(courses.map((c) => c.courseId).sort())
    // all pairs, not only listed neighbours, so a missing edge is caught too
    for (const a of courses) {
      for (const b of courses) {
        if (a === b) continue
        const shared = a.enrolledStudentIds.filter((id) => b.enrolledStudentIds.includes(id))
        expect(graph.getSharedStudentCount(a.courseId, b.courseId)).toBe(shared.length)
      }
    }
    // in the sample every pair of courses shares a student: a complete graph
    for (const course of courses) expect(graph.getDegree(course.courseId)).toBe(19)
  })

  it('links courses in a small hand-built chain', () => {
    // consecutive courses share one student
    const courses = Array.from({ length: 5 }, (_, i) => {
      const id = `C${i + 1}`
      return new Course(id, id, [`S${i}`, `S${i + 1}`])
    })
    const graph = new ConflictGraph(courses)
    graph.build()

    expect(graph.getNeighbors('C1')).toEqual(['C2'])
    expect(graph.getNeighbors('C2').sort()).toEqual(['C1', 'C3'])
    expect(graph.getSharedStudentCount('C1', 'C2')).toBe(1)
    expect(graph.getSharedStudentCount('C1', 'C3')).toBe(0)
  })

  it('counts a student listed twice in one course only once', () => {
    const graph = new ConflictGraph([
      new Course('A', 'A', ['s1', 's1']),
      new Course('B', 'B', ['s1']),
    ])
    graph.build()

    expect(graph.getSharedStudentCount('A', 'B')).toBe(1)
  })

  it('weights edges by the number of shared students', () => {
    const graph = new ConflictGraph([
      new Course('A', 'A', ['s1', 's2', 's3']),
      new Course('B', 'B', ['s1', 's2']),
    ])
    graph.build()

    expect(graph.getSharedStudentCount('A', 'B')).toBe(2)
    expect(graph.getSharedStudentCount('B', 'A')).toBe(2)
  })

  it('keeps courses without conflicts as isolated nodes', () => {
    const graph = new ConflictGraph([new Course('A', 'A', ['s1']), new Course('B', 'B', ['s2'])])
    graph.build()

    expect(graph.getNeighbors('A')).toEqual([])
    expect(graph.getDegree('A')).toBe(0)
  })

  it('orders courses deterministically by degree, size and code', () => {
    const courses = [
      new Course('C', 'C', ['s1']),
      new Course('A', 'A', ['s1', 's2']),
      new Course('B', 'B', ['s2', 's3', 's4']),
      new Course('D', 'D', ['s9']),
    ]
    const graph = new ConflictGraph(courses)
    graph.build()

    // degree: A=2, B=1, C=1, D=0; B and C tie on degree, then size, then course code decide
    const first = graph.getOrderedCourses().map((c) => c.courseId)
    const reversedInput = new ConflictGraph([...courses].reverse())
    reversedInput.build()

    expect(first).toEqual(['A', 'B', 'C', 'D'])
    expect(reversedInput.getOrderedCourses().map((c) => c.courseId)).toEqual(first)
  })
})

describe('ExamSchedulerEngine.generateSchedule [D4-2]', () => {
  it.todo('produces a schedule with zero hard-constraint violations on the sample data')
  it.todo('never returns an invalid timetable as a success (SR-08)')
})

describe('relaxation [D4-3]', () => {
  it.todo('adds slots per day before adding days')
  it.todo('finds a solution for a period that is initially too small')
  it.todo('returns null at the configured limits')
})

describe('scoring [D4-4]', () => {
  it.todo('scores a balanced schedule better than an unbalanced one')
})

describe('performance [D4-5]', () => {
  it.todo('solves the sample data in under 5 seconds')
})
