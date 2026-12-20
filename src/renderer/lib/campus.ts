import type { ClassroomDto, ScheduleDto, ExamAssignmentDto } from '../../shared/ipcTypes'

export const normalized = (value: string) => value.replace(/\s+/g, '').toUpperCase()
export function coursePrefix(code: string) {
  return normalized(code).match(/^\p{L}+(?=[_-]?\d)/u)?.[0] ?? ''
}

export type LocationRule = { building?: string; floor?: string }
export type Locations = Record<string, LocationRule>
export function roomPrefix(id: string) {
  return id
    .trim()
    .match(/^(\p{L}+)[ -]?\d+$/u)?.[1]
    .toUpperCase()
}

export function classifyRoom(id: string, rules: Locations = {}) {
  const code = normalized(id)
  const prefix = roomPrefix(id)
  const digits = code.match(/\d+$/)?.[0] ?? ''
  const online = code === 'ONLINE'
  const recognizable = prefix && (digits.length >= 3 || prefix.length === 1)
  const key = recognizable || online ? code : id
  const group = prefix ? rules['prefix:' + prefix] : undefined
  const manual = rules['room:' + key]
  const building = manual?.building || group?.building || (recognizable ? prefix : 'other')
  const floor =
    manual?.floor ||
    group?.floor ||
    (recognizable && /^[0-9]{3,4}$/.test(digits) ? String(Number(digits.slice(0, -2))) : 'unknown')
  return {
    building: online ? 'ONLINE' : building,
    floor: online ? 'unknown' : floor,
    key,
    physical: !online,
  }
}
export type Filters = { building: string; floor: string; prefix: string; query: string }
export const emptyFilters: Filters = { building: '', floor: '', prefix: '', query: '' }
export function matchesRoom(id: string, f: Filters, rules?: Locations) {
  const location = classifyRoom(id, rules)
  return (
    (!f.building || f.building === location.building) && (!f.floor || f.floor === location.floor)
  )
}
export function matchesCourse(id: string, f: Filters) {
  return (
    (!f.prefix || coursePrefix(id) === f.prefix) && normalized(id).includes(normalized(f.query))
  )
}
export function filteredSchedule(schedule: ScheduleDto | null, f: Filters, rules?: Locations) {
  if (!schedule || !Object.values(f).some(Boolean)) return schedule
  return {
    ...schedule,
    assignments: schedule.assignments.filter(
      (a) => matchesRoom(a.classroomId, f, rules) && matchesCourse(a.courseId, f),
    ),
  }
}

type Room = ReturnType<typeof classifyRoom> & { ids: string[]; capacity: number | null }
export type RoomUse = Room & { courses: Map<string, Set<string>>; students: Set<string> }
export function ratio(n: number, d: number) {
  return d > 0 ? (100 * n) / d : null
}
export function occupancy(rooms: RoomUse[]) {
  const physical = rooms.filter((r) => r.physical)
  const occupied = physical.filter((r) => r.courses.size > 0).length
  const capacity = physical.some((r) => r.capacity === null)
    ? null
    : physical.reduce((n, r) => n + (r.capacity ?? 0), 0)
  const assigned = physical.reduce((n, r) => n + r.students.size, 0)
  return {
    total: physical.length,
    occupied,
    free: physical.length - occupied,
    capacity,
    assigned,
    percent: ratio(occupied, physical.length),
    seats: ratio(assigned, capacity ?? 0),
  }
}
export function groups<T>(items: T[], key: (item: T) => string) {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(item)
  }
  return [...map].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
}
export function campusReport(
  inventory: ClassroomDto[],
  schedule: ScheduleDto,
  day: number,
  slot: number,
  filters: Filters = emptyFilters,
  catalog?: { courses: { courseId: string }[]; studentIds: string[] },
  rules?: Locations,
) {
  const rooms = new Map<string, Room>()
  for (const { classroomId, capacity } of inventory) {
    const location = classifyRoom(classroomId, rules)
    const room = rooms.get(location.key) ?? { ...location, ids: [] as string[], capacity }
    if (!room.ids.includes(classroomId)) room.ids.push(classroomId)
    if (!Number.isSafeInteger(capacity) || capacity <= 0 || capacity !== room.capacity)
      room.capacity = null
    rooms.set(room.key, room)
  }
  const selected = new Map<string, RoomUse>()
  for (const room of rooms.values())
    if (matchesRoom(room.ids[0], filters, rules))
      selected.set(room.key, { ...room, courses: new Map(), students: new Set() })
  const dates = Array.from({ length: schedule.daysCount }, () => ({
    courses: new Set<string>(),
    students: new Set<string>(),
  }))
  const sessions = Array.from({ length: schedule.slotsPerDay }, () => new Set<string>())
  const allExams = new Set<string>(),
    active = new Set<string>(),
    students = new Set<string>()
  // Count each physical room once per slot. Course filters must never free a booked room.
  const period = new Set<string>(),
    matching = new Set<string>()
  const invalid: ExamAssignmentDto[] = []
  const seatsByStudent = new Map<string, string>()
  const collisions = new Set<string>()
  const knownCourses = catalog && new Set(catalog.courses.map((c) => c.courseId))
  const knownStudents = catalog && new Set(catalog.studentIds)
  for (const a of schedule.assignments) {
    const { dayIndex: d, slotIndex: s } = a.timeSlot
    const key = classifyRoom(a.classroomId, rules).key
    if (
      !rooms.has(key) ||
      !Number.isInteger(d) ||
      !Number.isInteger(s) ||
      !dates[d] ||
      !sessions[s] ||
      !a.courseId.trim() ||
      (knownCourses && !knownCourses.has(a.courseId)) ||
      (knownStudents && a.studentIds.some((id) => !knownStudents.has(id)))
    ) {
      invalid.push(a)
      continue
    }
    const exam = JSON.stringify([s, a.courseId])
    allExams.add(JSON.stringify([d, s, a.courseId]))
    const room = selected.get(key)
    if (!room) continue
    if (room.physical) period.add(JSON.stringify([d, s, key]))
    const match = matchesCourse(a.courseId, filters)
    if (match) {
      dates[d].courses.add(exam)
      for (const id of a.studentIds) dates[d].students.add(id)
      if (room.physical && d === day) sessions[s].add(key)
    }
    if (d !== day || s !== slot) continue
    if (match) matching.add(key)
    active.add(a.courseId)
    if (!room.courses.has(a.courseId)) room.courses.set(a.courseId, new Set())
    for (const id of a.studentIds) {
      const previous = seatsByStudent.get(id)
      if (previous && previous !== key) collisions.add(id)
      seatsByStudent.set(id, key)
      students.add(id)
      room.students.add(id)
      room.courses.get(a.courseId)!.add(id)
    }
  }
  const list = [...selected.values()]
  const stats = occupancy(list)
  const buildings = groups(list, (r) => r.building).map(([name, items]) => ({
    name,
    items,
    ...occupancy(items),
    matched: items.filter((r) => matching.has(r.key)).length,
  }))
  return {
    list,
    stats,
    buildings,
    matching,
    invalid,
    collisions,
    scheduled: allExams.size,
    active: active.size,
    students: students.size,
    participating: buildings.filter((b) => b.occupied && b.name !== 'other').length,
    period: ratio(period.size, stats.total * schedule.daysCount * schedule.slotsPerDay),
    dates: dates.map((d) => ({ exams: d.courses.size, students: d.students.size })),
    sessions: sessions.map((set) => ratio(set.size, stats.total)),
  }
}
