import type { ClassroomDto } from '../../shared/ipcTypes'
import { classifyRoom, normalized, type Locations } from './campus'

export type Building = { name: string; floors: string[] }
export type CampusPlan = {
  buildings: Building[]
  rules: Locations
  previous?: { buildings: Building[]; rules: Locations }
}
export const unassigned = { building: 'other', floor: 'unknown' }
export function roomKey(id: string) {
  return 'room:' + classifyRoom(id).key
}
export function inventoryPlan(rooms: ClassroomDto[], plan: CampusPlan): CampusPlan {
  const buildings = new Map(plan.buildings.map((b) => [b.name, new Set(b.floors)]))
  for (const { classroomId } of rooms) {
    const { building, floor, physical } = classifyRoom(classroomId, plan.rules)
    if (!physical || building === 'other') continue
    if (!buildings.has(building)) buildings.set(building, new Set())
    if (floor !== 'unknown') buildings.get(building)!.add(floor)
  }
  return {
    ...plan,
    buildings: [...buildings].map(([name, levels]) => ({ name, floors: [...levels] })),
  }
}
export function removeBuilding(plan: CampusPlan, name: string, rooms: ClassroomDto[]) {
  const rules = { ...plan.rules }
  for (const { classroomId: id } of rooms)
    if (classifyRoom(id, rules).building === name) rules[roomKey(id)] = unassigned
  return { ...plan, buildings: plan.buildings.filter((b) => b.name !== name), rules }
}
const presetFloors: Record<string, string[]> = {
  A: ['1'],
  C: ['1', '2', '3', '4', '5', '6'],
  D: ['0', '1', '2', '3', '4'],
  E: ['1', '2', '3', '4', '5', '6'],
  K: ['1'],
  M: ['1', '2', '3', '4', '5'],
  GY: [],
  TESLA: [],
  UYBYO: [],
}
export function presetLocation(id: string) {
  const code = normalized(id)
  const area = code.match(/^(GY|TESLA|UYBYO)(?:[-.]?\d+)?$/)
  if (area) return { building: area[1], floor: 'unknown' }
  if (code === 'KLAB') return { building: 'K', floor: 'unknown' }
  const match = code.match(/^(ML|MB|CB|[ACDEKM])-?(\d{1,3})$/)
  if (!match) return unassigned
  return { building: match[1][0], floor: match[2].length === 3 ? match[2][0] : 'unknown' }
}
export function campusPreset(rooms: ClassroomDto[], current: CampusPlan): CampusPlan {
  const rules: Locations = {}
  for (const { classroomId: id } of rooms)
    if (classifyRoom(id).physical) rules[roomKey(id)] = presetLocation(id)
  return inventoryPlan(rooms, {
    buildings: Object.entries(presetFloors).map(([name, floors]) => ({ name, floors })),
    rules,
    previous: current.previous ?? { buildings: current.buildings, rules: current.rules },
  })
}
