import { describe, it, expect } from 'vitest'
import {
  campusReport,
  classifyRoom,
  coursePrefix,
  emptyFilters,
  filteredSchedule,
  occupancy,
} from '../../src/renderer/lib/campus'
import type { ScheduleDto } from '../../src/shared/ipcTypes'

const reference = {
  A: '1 129',
  C: '201-208 301 308 309 401-408 501-505 507 508 601-605 607-609',
  CB: '101',
  D: '002 021 022 024 112 201 202 206 208 222 302 306 307 311-316 321 411 412 421 422',
  E: '1 101-105 109-114 201-205 209-214 301 302 307 401-411 501-511 601 602 608',
  G: '001',
  K: '102 103 104',
  M: '01 101-105 201-206 301-306 401-406 502-511',
  MB: '158 160 161',
  ML: '102-105 201-203 205',
}
describe('campus identifiers', () => {
  it('classifies every reference room with or without a space, without inventing floors', () => {
    for (const [prefix, values] of Object.entries(reference)) {
      for (const range of values.split(' ')) {
        const [first, last] = range.split('-')
        const numbers = last
          ? Array.from({ length: Number(last) - Number(first) + 1 }, (_, i) =>
              String(Number(first) + i),
            )
          : [first]
        for (const n of numbers) {
          const room = classifyRoom(prefix + ' ' + n)
          expect(room).toEqual(classifyRoom(prefix + n))
          expect(room.building).toBe(prefix)
          expect(room.floor).toBe(n.length === 3 ? n[0] : 'unknown')
        }
      }
    }
  })
  it('keeps special and unrecognized IDs distinct', () => {
    for (const name of [
      'GY',
      'TESLA',
      'UYBYO',
      'Hastane',
      'Room 12',
      'Main Hall',
      'Classroom_01',
      'LAB-A',
      'CustomRoomName',
    ])
      expect(classifyRoom(name).building).toBe('other')
    expect(classifyRoom('Room 1').building).toBe('other')
    expect(classifyRoom('online').physical).toBe(false)
  })
  it('infers unfamiliar buildings and permits group and room overrides', () => {
    for (const id of ['S101', 'S102', 'S302', 'B201', 'Z405', 'X501'])
      expect(classifyRoom(id)).toMatchObject({ building: id[0], floor: id[1] })
    const rules = { 'prefix:ML': { building: 'M', floor: 'Lab' }, 'room:ML101': { floor: '4' } }
    expect(classifyRoom('ML101', rules)).toMatchObject({ building: 'M', floor: '4' })
    expect(classifyRoom('ML102', rules)).toMatchObject({ building: 'M', floor: 'Lab' })
    expect(classifyRoom('ML102')).toMatchObject({ building: 'ML', floor: '1' })
  })
  it('extracts variable prefixes', () => {
    for (const prefix of 'CE SE EEE MATH PHYS ENG CIVE ARCH IAED ECON PSY HUK LAW MED BME COMM'.split(
      ' ',
    )) {
      expect(coursePrefix(prefix + ' 323')).toBe(prefix)
      expect(coursePrefix(prefix.toLowerCase() + '323')).toBe(prefix)
    }
    expect(coursePrefix('123')).toBe('')
  })
})
const rooms = ['M 403', 'M405', 'M301', 'ML101', 'ONLINE'].map((classroomId, i) => ({
  classroomId,
  capacity: 10 * (i + 1),
}))
function exam(
  courseId: string,
  classroomId: string,
  studentIds: string[],
  dayIndex = 0,
  slotIndex = 0,
) {
  return {
    courseId,
    classroomId,
    studentIds,
    timeSlot: { dayIndex, slotIndex, timeLabel: '09:00' },
  }
}
const schedule: ScheduleDto = {
  daysCount: 2,
  slotsPerDay: 2,
  assignments: [
    exam('SE 302', 'M 403', ['a', 'b']),
    exam('SE 302', 'M403', ['b']),
    exam('SE 302', 'M301', ['c']),
    exam('LAW104', 'ONLINE', ['d']),
    exam('EEE242', 'M405', ['c'], 0, 1),
    exam('CE 323', 'M301', ['d'], 1),
  ],
}
describe('room sessions', () => {
  it('deduplicates split exams, seats, physical rooms and students on each date', () => {
    const r = campusReport(rooms, schedule, 0, 0)
    expect(r).toMatchObject({
      active: 2,
      scheduled: 4,
      students: 4,
      participating: 1,
      period: 25,
      stats: { total: 4, occupied: 2, free: 2, percent: 50, assigned: 3, capacity: 100, seats: 3 },
    })
    expect(r.dates).toEqual([
      { exams: 3, students: 4 },
      { exams: 1, students: 1 },
    ])
    expect(r.sessions).toEqual([50, 25])
    expect(occupancy(r.list.filter((room) => room.floor === '4')).percent).toBe(50)
    expect(r.buildings.find((b) => b.name === 'M')?.percent).toBeCloseTo(200 / 3)
    expect(campusReport(rooms, schedule, 1, 1).stats.percent).toBe(0)
  })
  it('combines filters while retaining true availability and source IDs', () => {
    const f = { building: 'M', floor: '4', prefix: 'SE', query: 'se30' }
    expect(filteredSchedule(schedule, f)?.assignments[0].classroomId).toBe('M 403')
    const r = campusReport(rooms, schedule, 0, 1, f)
    expect(r.stats.occupied).toBe(1)
    expect(r.sessions).toEqual([50, 0])
    expect(r.dates[0]).toEqual({ exams: 1, students: 2 })
    expect(
      campusReport(rooms, schedule, 0, 0, { ...emptyFilters, building: 'ONLINE' }).stats.percent,
    ).toBeNull()
  })
  it('does not count a classroom alias twice or assume conflicting capacities are correct', () => {
    const r = campusReport([...rooms, { classroomId: 'M403', capacity: 15 }], schedule, 0, 0)
    expect(r.stats.total).toBe(4)
    expect(r.stats.capacity).toBeNull()
    expect(r.list[0].ids).toEqual(['M 403', 'M403'])
    const duplicate = campusReport(
      rooms,
      { ...schedule, assignments: [...schedule.assignments, exam('X1', 'M301', ['a'])] },
      0,
      0,
    )
    expect(duplicate.collisions.has('a')).toBe(true)
    expect(duplicate.students).toBe(4)
  })
  it('handles invalid assignments, unknown capacity and overbooking without clamping rates', () => {
    const broken = {
      ...schedule,
      assignments: [...schedule.assignments, exam('X1', 'absent', []), exam('X2', 'M405', [], 3)],
    }
    const r = campusReport(
      [
        { classroomId: 'M403', capacity: 1 },
        { classroomId: 'M301', capacity: 0 },
      ],
      broken,
      0,
      0,
    )
    expect(r.invalid).toHaveLength(4)
    expect(r.stats.seats).toBeNull()
    expect(occupancy([r.list[0]]).seats).toBe(200)
  })
})
