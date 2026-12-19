import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { classifyRoom, roomPrefix, type Locations, type LocationRule } from '../lib/campus'
import { useAppStore } from './useAppStore'

// Scope display preferences to the classroom file. Never send them to the scheduler or CSV.
const empty: Locations = {}
const usePreferences = create<{ files: Record<string, Locations> }>()(
  persist(() => ({ files: {} }), { name: 'exam-room-locations' }),
)
function fileKey() {
  return (
    'file:' + (useAppStore.getState().importStatus?.classrooms.filePath ?? 'edited-classrooms.csv')
  )
}
export function useLocations() {
  const file = useAppStore((s) => s.importStatus?.classrooms.filePath)
  return usePreferences((s) => s.files['file:' + (file ?? 'edited-classrooms.csv')] ?? empty)
}
export function saveLocation(id: string, rule?: LocationRule, group = false, oldId?: string) {
  const file = fileKey()
  usePreferences.setState(({ files }) => {
    const rules = { ...files[file] }
    if (oldId) delete rules['room:' + classifyRoom(oldId).key]
    const key = group ? 'prefix:' + roomPrefix(id) : 'room:' + classifyRoom(id).key
    if (rule?.building || rule?.floor) rules[key] = rule
    else delete rules[key]
    return { files: { ...files, [file]: rules } }
  })
}
