import { useMemo } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { roomPrefix, type Locations, type LocationRule } from '../lib/campus'
import { inventoryPlan, roomKey, presetLocation, type CampusPlan } from '../lib/buildings'
import { useAppStore } from './useAppStore'

// Keep the original per-file overrides readable. No building metadata travels to the solver.
const empty: Locations = {}
const usePreferences = create<{
  files: Record<string, Locations>
  plans: Record<string, Omit<CampusPlan, 'rules'>>
}>()(persist(() => ({ files: {}, plans: {} }), { name: 'exam-room-locations' }))
const fileKey = (path?: string | null) => 'file:' + (path ?? 'edited-classrooms.csv')
function useFile() {
  return useAppStore((s) => fileKey(s.importStatus?.classrooms.filePath))
}
export function useLocations() {
  const file = useFile()
  const rules = usePreferences((s) => s.files[file] ?? empty)
  const active = usePreferences((s) => !!s.plans[file]?.previous)
  const rooms = useAppStore((s) => s.dataset?.classrooms)
  return useMemo(() => {
    if (!active) return rules
    const mapped = { ...rules }
    for (const room of rooms ?? [])
      mapped[roomKey(room.classroomId)] ??= presetLocation(room.classroomId)
    return mapped
  }, [rules, active, rooms])
}
export function useCampusPlan() {
  const file = useFile()
  const meta = usePreferences((s) => s.plans[file])
  const rules = useLocations()
  const rooms = useAppStore((s) => s.dataset?.classrooms ?? s.lastResult?.classrooms)
  return useMemo(
    () => inventoryPlan(rooms ?? [], { ...meta, buildings: meta?.buildings ?? [], rules }),
    [rooms, meta, rules],
  )
}
export function savePlan({ rules, ...meta }: CampusPlan) {
  const file = fileKey(useAppStore.getState().importStatus?.classrooms.filePath)
  usePreferences.setState(({ files, plans }) => ({
    files: { ...files, [file]: rules },
    plans: { ...plans, [file]: meta },
  }))
}
export function saveLocation(id: string, rule?: LocationRule, group = false, oldId?: string) {
  const file = fileKey(useAppStore.getState().importStatus?.classrooms.filePath)
  usePreferences.setState(({ files }) => {
    const rules = { ...files[file] }
    if (oldId) delete rules[roomKey(oldId)]
    const key = group ? 'prefix:' + roomPrefix(id) : roomKey(id)
    if (rule?.building || rule?.floor) rules[key] = rule
    else delete rules[key]
    return { files: { ...files, [file]: rules } }
  })
}
