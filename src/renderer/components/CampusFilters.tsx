import { useId, useMemo, useState } from 'react'
import type { ScheduleDto } from '../../shared/ipcTypes'
import {
  classifyRoom,
  coursePrefix,
  emptyFilters,
  filteredSchedule,
  type Filters,
} from '../lib/campus'
import { useAppStore } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'
import { Button, FormField, Input, Select } from './ui'

type Copy = ReturnType<typeof useLanguage>['text']['campus']
export function buildingLabel(name: string, t: Copy) {
  if (name === 'other') return t.other
  if (name === 'HASTANE') return t.hospital
  return name.length === 1 ? name + ' ' + t.block : name
}
export function floorLabel(name: string, t: Copy) {
  if (name === 'unknown') return t.unknown
  if (name === 'lab') return t.lab
  if (name === 'ML') return 'ML · ' + t.lab
  return /^\d+$/.test(name) ? t.floor + ' ' + name : name
}
export function useCampusFilters(source: ScheduleDto | null) {
  const [filters, setFilters] = useState(emptyFilters)
  const schedule = useMemo(() => filteredSchedule(source, filters), [source, filters])
  return { filters, setFilters, schedule, source }
}

export function CampusFilters({
  filters: f,
  setFilters,
  source,
  coursesOnly = false,
  overview = false,
}: {
  filters: Filters
  setFilters: (f: Filters) => void
  source: ScheduleDto | null
  coursesOnly?: boolean
  overview?: boolean
}) {
  const { text } = useLanguage()
  const t = text.campus
  const id = useId()
  const dataset = useAppStore((s) => s.dataset)
  const rooms = useAppStore((s) => s.lastResult?.classrooms)
  const locations = useMemo(
    () => (rooms ?? dataset?.classrooms ?? []).map((r) => classifyRoom(r.classroomId)),
    [rooms, dataset],
  )
  const prefixes = useMemo(
    () =>
      [
        ...new Set(
          (dataset?.courses ?? source?.assignments ?? [])
            .map((c) => coursePrefix(c.courseId))
            .filter(Boolean),
        ),
      ].sort(),
    [dataset, source],
  )
  const buildings = [...new Set(locations.map((r) => r.building))].sort()
  const floors = [
    ...new Set(
      locations.filter((r) => !f.building || r.building === f.building).map((r) => r.floor),
    ),
  ].sort()
  const active = Object.values(f).some(Boolean)
  const choice = (
    key: 'prefix' | 'building' | 'floor',
    options: string[],
    label: (value: string) => string,
  ) => (
    <FormField label={t[key]} htmlFor={id + key} className="min-w-32 flex-1">
      <Select
        id={id + key}
        data-filter={key}
        value={f[key]}
        onChange={(e) =>
          setFilters({ ...f, [key]: e.target.value, ...(key === 'building' ? { floor: '' } : {}) })
        }
      >
        <option value="">{t.all}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {label(o)}
          </option>
        ))}
      </Select>
    </FormField>
  )
  return (
    <div className="grid min-w-0 gap-2 print:hidden">
      <div className="flex flex-wrap items-end gap-3">
        {!coursesOnly && choice('building', buildings, (v) => buildingLabel(v, t))}
        {!coursesOnly && choice('floor', floors, (v) => floorLabel(v, t))}
        {prefixes.length > 0 && choice('prefix', prefixes, (v) => v)}
        <FormField label={t.query} htmlFor={id + 'query'} className="min-w-40 flex-[1.4]">
          <Input
            id={id + 'query'}
            data-filter="query"
            type="search"
            placeholder={text.courseView.code}
            value={f.query}
            onChange={(e) => setFilters({ ...f, query: e.target.value })}
          />
        </FormField>
        <Button size="md" disabled={!active} onClick={() => setFilters(emptyFilters)}>
          {t.reset}
        </Button>
      </div>
      {overview
        ? (f.query || f.prefix) && <p className="type-caption">{t.scope}</p>
        : active && <p className="type-caption">{t.allExports}</p>}
    </div>
  )
}
