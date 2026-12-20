import { useState } from 'react'
import type { ClassroomDto, DatasetMutation } from '../../shared/ipcTypes'
import { classifyRoom, roomPrefix } from '../lib/campus'
import { useLocations, saveLocation } from '../store/locations'
import { useAppStore } from '../store/useAppStore'
import { localizeIpcErrorStructured } from '../lib/localizeError'
import { DataTable } from './DataTable'
import { useLanguage } from './LanguageProvider'
import { Alert, Button, Input, Modal } from './ui'

export type RecordKind = 'addStudent' | 'addCourse' | 'addClassroom'
export function RecordDialog({
  kind,
  room,
  close,
  saved,
}: {
  kind: RecordKind
  room?: ClassroomDto
  close: () => void
  saved: () => void
}) {
  const { text, language } = useLanguage()
  const t = text.dataEditor
  const data = useAppStore((s) => s.dataset)
  const mutate = useAppStore((s) => s.mutateDataset)
  const rules = useLocations()
  const [value, setValue] = useState(room?.classroomId ?? '')
  const [capacity, setCapacity] = useState(room ? String(room.capacity) : '')
  const [selected, setSelected] = useState(new Set<string>())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [group, setGroup] = useState(false)
  const initial = room && rules['room:' + classifyRoom(room.classroomId).key]
  const [building, setBuilding] = useState(initial?.building ?? '')
  const [floor, setFloor] = useState(initial?.floor ?? '')
  const id = value.trim()
  const prefix = roomPrefix(id)
  const location = classifyRoom(
    id,
    !group && prefix ? { ['prefix:' + prefix]: rules['prefix:' + prefix] } : {},
  )
  const isStudent = kind === 'addStudent'
  const isRoom = kind === 'addClassroom'
  const ids = data?.studentIds ?? []
  const codes = data?.courses.map((c) => c.courseId) ?? []
  const options = isStudent ? codes : ids
  const duplicate = isRoom
    ? data?.classrooms.some((r) => r.classroomId === id && id !== room?.classroomId)
    : (isStudent ? ids : codes).includes(id)
  const label = isStudent
    ? text.studentView.studentId
    : isRoom
      ? text.lookup.roomName
      : text.courseView.code
  async function submit() {
    if (!id || duplicate || busy) return
    const mutation: DatasetMutation =
      kind === 'addStudent'
        ? { kind, studentId: id, courseIds: [...selected] }
        : kind === 'addCourse'
          ? { kind, courseId: id, studentIds: [...selected] }
          : room
            ? {
                kind: 'updateClassroom',
                oldId: room.classroomId,
                classroomId: id,
                capacity: Number(capacity),
              }
            : { kind, classroomId: id, capacity: Number(capacity) }
    setBusy(true)
    try {
      if (!room || id !== room.classroomId || Number(capacity) !== room.capacity) {
        const result = await mutate(mutation)
        if (!result.ok) {
          setError(
            localizeIpcErrorStructured(result.error.code, result.error.message, language).summary,
          )
          return
        }
      }
      if (isRoom)
        saveLocation(
          id,
          { building: building.trim(), floor: floor.trim() },
          group && !!prefix,
          room?.classroomId,
        )
      saved()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title={room ? t.edit + ' · ' + room.classroomId : text.lookup[kind]}
      closeLabel={text.common.close}
      onClose={() => {
        if (!busy) close()
      }}
      size={isRoom ? 'sm' : 'md'}
    >
      <form
        className="grid gap-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <label className="grid gap-1">
          {label}
          <Input
            required
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setError('')
              setGroup(false)
            }}
          />
        </label>
        {isRoom ? (
          <>
            <label className="grid gap-1">
              {t.capacity}
              <Input
                type="number"
                required
                min={1}
                step={1}
                max={Number.MAX_SAFE_INTEGER}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
            </label>
            {location.physical && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">
                    {text.campus.building}
                    <Input
                      value={building}
                      placeholder={
                        location.building === 'other' ? text.lookup.automatic : location.building
                      }
                      onChange={(e) => setBuilding(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1">
                    {text.campus.floor}
                    <Input
                      value={floor}
                      placeholder={
                        location.floor === 'unknown' ? text.lookup.automatic : location.floor
                      }
                      onChange={(e) => setFloor(e.target.value)}
                    />
                  </label>
                </div>
                {prefix && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={group}
                      onChange={(e) => setGroup(e.target.checked)}
                    />
                    {text.lookup.group(prefix)}
                  </label>
                )}
              </>
            )}
          </>
        ) : (
          options.length > 0 && (
            <DataTable
              rows={options}
              pageSize={8}
              maxHeightClass="max-h-48"
              getRowKey={(x) => x}
              searchPlaceholder={t.search}
              columns={[
                {
                  key: 'id',
                  header:
                    (isStudent ? t.enrolledCourses : t.enrolledStudents) +
                    ' (' +
                    selected.size +
                    ')',
                  sortValue: (x) => x,
                  render: (x) => (
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selected.has(x)}
                        onChange={() => {
                          const next = new Set(selected)
                          if (next.has(x)) next.delete(x)
                          else next.add(x)
                          setSelected(next)
                        }}
                      />
                      {x}
                    </label>
                  ),
                },
              ]}
            />
          )
        )}
        {(duplicate || error) && (
          <Alert variant="error" message={duplicate ? text.lookup.duplicate : error} />
        )}
        <div className="flex justify-end gap-2">
          <Button disabled={busy} onClick={close}>
            {t.cancel}
          </Button>
          <Button type="submit" variant="primary" disabled={!id || duplicate} loading={busy}>
            {t.save}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
