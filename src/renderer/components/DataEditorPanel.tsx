/**
 * @file DataEditorPanel.tsx
 * @module renderer/components
 *
 * Responsibility: Post-import interactive dataset editor allowing Student Affairs to
 * inspect, add, rename, edit capacities, manage course/student enrollments, delete records,
 * and save edited datasets back to standard SRS CSV files without leaving the app.
 */
import { RecordDialog, type RecordKind } from './RecordDialog'
import { useLocations, saveLocation } from '../store/locations'
import { classifyRoom } from '../lib/campus'
import { buildingLabel, floorLabel } from './CampusFilters'
import { useEffect, useMemo, useState } from 'react'
import type { InputCategory, IpcErrorCode } from '../../shared/ipcTypes'
import { localizeIpcErrorStructured } from '../lib/localizeError'
import { useAppStore } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'
import { Alert, Badge, Button, Card, CardHeader, Input, Tabs } from './ui'

interface DataEditorPanelProps {
  initialTab?: InputCategory
}

export function DataEditorPanel({ initialTab = 'students' }: DataEditorPanelProps) {
  const { language, numbers, text } = useLanguage()
  const copy = text.dataEditor
  const dataset = useAppStore((state) => state.dataset)
  const loadDataset = useAppStore((state) => state.loadDataset)
  const mutateDataset = useAppStore((state) => state.mutateDataset)
  const exportDataset = useAppStore((state) => state.exportDataset)
  const pushToast = useAppStore((state) => state.pushToast)
  const running = useAppStore((state) => state.running)
  const exporting = useAppStore((state) => state.exporting)

  const [activeTab, setActiveTab] = useState<InputCategory>(initialTab)
  const [search, setSearch] = useState('')
  const [error, setError] = useState<{ code: IpcErrorCode; message: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const [dialog, setDialog] = useState<RecordKind | null>(null)
  const rules = useLocations()
  // Inline edit state
  const [editingStudent, setEditingStudent] = useState<string | null>(null)
  const [editingStudentValue, setEditingStudentValue] = useState('')
  const [managingStudentId, setManagingStudentId] = useState<string | null>(null)

  const [editingCourse, setEditingCourse] = useState<string | null>(null)
  const [editingCourseValue, setEditingCourseValue] = useState('')

  const [editingRoom, setEditingRoom] = useState<string | null>(null)
  // Attendance tab state
  const [selectedCourseId, setSelectedCourseId] = useState<string>('')
  const [availableSearch, setAvailableSearch] = useState('')

  const [prevInitialTab, setPrevInitialTab] = useState<InputCategory>(initialTab)
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab)
    setActiveTab(initialTab)
  }

  useEffect(() => {
    void loadDataset()
  }, [loadDataset])

  const studentIds = useMemo(() => dataset?.studentIds ?? [], [dataset])
  const courses = useMemo(() => dataset?.courses ?? [], [dataset])
  const classrooms = useMemo(() => dataset?.classrooms ?? [], [dataset])
  const modifiedCategories = dataset?.modifiedCategories ?? []

  const effectiveCourseId = useMemo(() => {
    if (selectedCourseId && courses.some((c) => c.courseId === selectedCourseId)) {
      return selectedCourseId
    }
    return courses[0]?.courseId ?? ''
  }, [selectedCourseId, courses])

  const coursesPerStudent = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const c of courses) {
      for (const sid of c.enrolledStudentIds) {
        const list = map.get(sid) ?? []
        list.push(c.courseId)
        map.set(sid, list)
      }
    }
    return map
  }, [courses])

  const maxSingleCapacity = useMemo(
    () => classrooms.reduce((max, r) => Math.max(max, r.capacity), 0),
    [classrooms],
  )
  const totalCapacity = useMemo(
    () => classrooms.reduce((sum, r) => sum + r.capacity, 0),
    [classrooms],
  )

  async function runMutation(action: () => ReturnType<typeof mutateDataset>): Promise<boolean> {
    setError(null)
    setBusy(true)
    try {
      const result = await action()
      if (!result.ok) {
        setError(result.error)
        return false
      }
      return true
    } finally {
      setBusy(false)
    }
  }

  async function handleExportDatasets() {
    const res = await exportDataset()
    if (!res.ok) {
      pushToast('error', res.error.message)
    } else if (res.data.saved && res.data.filePath) {
      pushToast('success', copy.exportSuccess(res.data.filePath))
    }
  }

  const disabled = busy || running
  const needle = search.trim().toLowerCase()

  const filteredStudents = useMemo(
    () => (needle ? studentIds.filter((id) => id.toLowerCase().includes(needle)) : studentIds),
    [studentIds, needle],
  )
  const filteredCourses = useMemo(
    () => (needle ? courses.filter((c) => c.courseId.toLowerCase().includes(needle)) : courses),
    [courses, needle],
  )
  const filteredClassrooms = useMemo(
    () =>
      needle ? classrooms.filter((r) => r.classroomId.toLowerCase().includes(needle)) : classrooms,
    [classrooms, needle],
  )

  const selectedCourse = courses.find((c) => c.courseId === effectiveCourseId) ?? null
  const enrolledSet = useMemo(
    () => new Set(selectedCourse?.enrolledStudentIds ?? []),
    [selectedCourse],
  )
  const filteredEnrolled = useMemo(() => {
    const list = selectedCourse?.enrolledStudentIds ?? []
    return needle ? list.filter((id) => id.toLowerCase().includes(needle)) : list
  }, [selectedCourse, needle])
  const filteredAvailable = useMemo(() => {
    const availNeedle = availableSearch.trim().toLowerCase()
    return studentIds.filter(
      (id) => !enrolledSet.has(id) && (!availNeedle || id.toLowerCase().includes(availNeedle)),
    )
  }, [studentIds, enrolledSet, availableSearch])

  const fieldClass =
    'min-h-10 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900'

  return (
    <Card aria-labelledby="data-editor-heading" data-testid="data-editor-panel">
      <CardHeader
        title={copy.title}
        description={copy.subtitle}
        headingId="data-editor-heading"
        actions={
          <Button
            variant="secondary"
            loading={exporting}
            disabled={
              exporting ||
              (studentIds.length === 0 && courses.length === 0 && classrooms.length === 0)
            }
            onClick={() => void handleExportDatasets()}
          >
            {copy.exportCsvs}
          </Button>
        }
      />

      {modifiedCategories.length > 0 && (
        <Alert variant="warning" message={copy.modifiedNote} className="shadow-none" />
      )}

      {error &&
        (() => {
          const localized = localizeIpcErrorStructured(error.code, error.message, language)
          return (
            <Alert
              variant="error"
              message={localized.summary}
              technicalDetails={localized.technicalDetails}
              technicalDetailsLabel={text.common.technicalDetails}
              className="shadow-none"
            />
          )
        })()}

      <div className="flex flex-wrap gap-2">
        {(['addStudent', 'addCourse', 'addClassroom'] as const).map((kind) => (
          <Button
            key={kind}
            disabled={disabled || !dataset}
            onClick={() => {
              setError(null)
              setEditingRoom(null)
              setDialog(kind)
            }}
          >
            {text.lookup[kind]}
          </Button>
        ))}
      </div>
      {dialog && (
        <RecordDialog
          kind={dialog}
          room={classrooms.find((r) => r.classroomId === editingRoom)}
          close={() => setDialog(null)}
          saved={() => {
            setActiveTab(
              dialog === 'addStudent'
                ? 'students'
                : dialog === 'addCourse'
                  ? 'courses'
                  : 'classrooms',
            )
            setSearch('')
            setDialog(null)
          }}
        />
      )}
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3">
        <Tabs
          ariaLabel={copy.title}
          value={activeTab}
          onChange={(cat) => {
            setActiveTab(cat)
            setSearch('')
            setError(null)
          }}
          items={(
            [
              ['students', studentIds.length],
              ['courses', courses.length],
              ['classrooms', classrooms.length],
              ['attendance', courses.filter((c) => c.enrolledStudentIds.length > 0).length],
            ] as [InputCategory, number][]
          ).map(([cat, count]) => ({
            value: cat,
            label: copy.tabs[cat],
            badge: (
              <Badge variant={activeTab === cat ? 'info' : 'neutral'}>
                {numbers.format(count)}
              </Badge>
            ),
          }))}
        />

        <div className="w-full sm:w-64">
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
            placeholder={copy.search}
            aria-label={copy.search}
          />
        </div>
      </div>

      {/* STUDENTS TAB */}
      {activeTab === 'students' && (
        <div className="grid gap-3">
          {managingStudentId && (
            <div className="rounded-xl border border-brand-500/40 bg-brand-50 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-[var(--exam-navy)]">
                  {copy.manageStudentCourses(managingStudentId)}
                </h3>
                <button
                  type="button"
                  className="exam-secondary-action"
                  onClick={() => setManagingStudentId(null)}
                >
                  {copy.done}
                </button>
              </div>
              {courses.length === 0 ? (
                <p className="exam-muted">{copy.noCourses}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {courses.map((course) => {
                    const enrolled = course.enrolledStudentIds.includes(managingStudentId)
                    return (
                      <label
                        key={course.courseId}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          enrolled
                            ? 'border-[var(--exam-navy)] bg-[var(--exam-navy)] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={enrolled}
                          disabled={disabled}
                          onChange={() => {
                            const currentCourses = coursesPerStudent.get(managingStudentId) ?? []
                            const nextCourses = enrolled
                              ? currentCourses.filter((c) => c !== course.courseId)
                              : [...currentCourses, course.courseId]
                            void runMutation(() =>
                              mutateDataset({
                                kind: 'setStudentCourses',
                                studentId: managingStudentId,
                                courseIds: nextCourses,
                              }),
                            )
                          }}
                        />
                        {course.courseId}
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {studentIds.length === 0 ? (
            <p className="exam-muted">{copy.noStudents}</p>
          ) : filteredStudents.length === 0 ? (
            <p className="exam-muted">{copy.noMatches}</p>
          ) : (
            <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 bg-brand-50 text-left text-[var(--exam-navy)]">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2">{copy.tabs.students}</th>
                    <th className="border-b border-slate-200 px-3 py-2">{copy.enrolledCourses}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-right">
                      {copy.actions}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.slice(0, 200).map((sid) => {
                    const enrolledCount = coursesPerStudent.get(sid)?.length ?? 0
                    const isEditing = editingStudent === sid
                    return (
                      <tr key={sid} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="px-3 py-2 font-medium">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editingStudentValue}
                              onChange={(e) => setEditingStudentValue(e.currentTarget.value)}
                              className={`${fieldClass} w-48`}
                              autoFocus
                            />
                          ) : (
                            sid
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {numbers.format(enrolledCount)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  className="rounded border border-emerald-600 bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                                  disabled={disabled}
                                  onClick={() =>
                                    void runMutation(() =>
                                      mutateDataset({
                                        kind: 'renameStudent',
                                        oldId: sid,
                                        newId: editingStudentValue.trim(),
                                      }),
                                    ).then((ok) => {
                                      if (ok) setEditingStudent(null)
                                    })
                                  }
                                >
                                  {copy.save}
                                </button>
                                <button
                                  type="button"
                                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700"
                                  onClick={() => setEditingStudent(null)}
                                >
                                  {copy.cancel}
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[var(--exam-navy)] hover:bg-slate-100"
                                  disabled={disabled}
                                  onClick={() => setManagingStudentId(sid)}
                                >
                                  {copy.manageEnrollments}
                                </button>
                                <button
                                  type="button"
                                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[var(--exam-navy)] hover:bg-slate-100"
                                  disabled={disabled}
                                  onClick={() => {
                                    setEditingStudent(sid)
                                    setEditingStudentValue(sid)
                                  }}
                                >
                                  {copy.rename}
                                </button>
                                <button
                                  type="button"
                                  className="rounded border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                                  disabled={disabled}
                                  onClick={() =>
                                    void runMutation(() =>
                                      mutateDataset({ kind: 'deleteStudent', studentId: sid }),
                                    )
                                  }
                                >
                                  {copy.delete}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* COURSES TAB */}
      {activeTab === 'courses' && (
        <div className="grid gap-3">
          {courses.length === 0 ? (
            <p className="exam-muted">{copy.noCourses}</p>
          ) : filteredCourses.length === 0 ? (
            <p className="exam-muted">{copy.noMatches}</p>
          ) : (
            <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 bg-brand-50 text-left text-[var(--exam-navy)]">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2">{copy.tabs.courses}</th>
                    <th className="border-b border-slate-200 px-3 py-2">{copy.enrolledStudents}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-right">
                      {copy.actions}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCourses.map((course) => {
                    const count = course.enrolledStudentIds.length
                    const isEditing = editingCourse === course.courseId
                    const capBadge =
                      classrooms.length === 0
                        ? null
                        : count > totalCapacity
                          ? { text: copy.overTotal, cls: 'bg-red-100 text-red-800' }
                          : count > maxSingleCapacity
                            ? { text: copy.needsSplit, cls: 'bg-amber-100 text-amber-900' }
                            : { text: copy.fitsSingle, cls: 'bg-emerald-50 text-emerald-800' }
                    return (
                      <tr
                        key={course.courseId}
                        className="border-b border-slate-100 hover:bg-slate-50"
                      >
                        <td className="px-3 py-2 font-medium">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editingCourseValue}
                              onChange={(e) => setEditingCourseValue(e.currentTarget.value)}
                              className={`${fieldClass} w-48`}
                              autoFocus
                            />
                          ) : (
                            course.courseId
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-medium">{numbers.format(count)}</span>
                          {capBadge && (
                            <span
                              className={`ms-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${capBadge.cls}`}
                            >
                              {capBadge.text}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  className="rounded border border-emerald-600 bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                                  disabled={disabled}
                                  onClick={() =>
                                    void runMutation(() =>
                                      mutateDataset({
                                        kind: 'renameCourse',
                                        oldId: course.courseId,
                                        newId: editingCourseValue.trim(),
                                      }),
                                    ).then((ok) => {
                                      if (ok) setEditingCourse(null)
                                    })
                                  }
                                >
                                  {copy.save}
                                </button>
                                <button
                                  type="button"
                                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700"
                                  onClick={() => setEditingCourse(null)}
                                >
                                  {copy.cancel}
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[var(--exam-navy)] hover:bg-slate-100"
                                  disabled={disabled}
                                  onClick={() => {
                                    setSelectedCourseId(course.courseId)
                                    setActiveTab('attendance')
                                    setSearch('')
                                  }}
                                >
                                  {copy.manageEnrollments}
                                </button>
                                <button
                                  type="button"
                                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[var(--exam-navy)] hover:bg-slate-100"
                                  disabled={disabled}
                                  onClick={() => {
                                    setEditingCourse(course.courseId)
                                    setEditingCourseValue(course.courseId)
                                  }}
                                >
                                  {copy.rename}
                                </button>
                                <button
                                  type="button"
                                  className="rounded border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                                  disabled={disabled}
                                  onClick={() =>
                                    void runMutation(() =>
                                      mutateDataset({
                                        kind: 'deleteCourse',
                                        courseId: course.courseId,
                                      }),
                                    )
                                  }
                                >
                                  {copy.delete}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* CLASSROOMS TAB */}
      {activeTab === 'classrooms' && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-700">
              {copy.totalSeats(numbers.format(totalCapacity), numbers.format(classrooms.length))}
            </p>
          </div>

          {classrooms.length === 0 ? (
            <p className="exam-muted">{copy.noClassrooms}</p>
          ) : filteredClassrooms.length === 0 ? (
            <p className="exam-muted">{copy.noMatches}</p>
          ) : (
            <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 bg-brand-50 text-left text-[var(--exam-navy)]">
                  <tr>
                    <th className="border-b border-slate-200 px-3 py-2">{copy.tabs.classrooms}</th>
                    <th className="border-b border-slate-200 px-3 py-2">{copy.capacity}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-right">
                      {copy.actions}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClassrooms.map((room) => {
                    const location = classifyRoom(room.classroomId, rules)
                    return (
                      <tr
                        key={room.classroomId}
                        className="border-b border-slate-100 hover:bg-slate-50"
                      >
                        <td className="px-3 py-2 font-medium">
                          {room.classroomId}
                          <div className="type-caption">
                            {buildingLabel(location.building, text.campus)} ·{' '}
                            {floorLabel(location.floor, text.campus)}
                          </div>
                        </td>
                        <td className="px-3 py-2">{numbers.format(room.capacity)}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[var(--exam-navy)] hover:bg-slate-100"
                              disabled={disabled}
                              onClick={() => {
                                setEditingRoom(room.classroomId)
                                setDialog('addClassroom')
                              }}
                            >
                              {copy.edit}
                            </button>
                            <button
                              type="button"
                              className="rounded border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                              disabled={disabled}
                              onClick={() =>
                                void runMutation(() =>
                                  mutateDataset({
                                    kind: 'deleteClassroom',
                                    classroomId: room.classroomId,
                                  }),
                                ).then((ok) => {
                                  if (ok) saveLocation(room.classroomId)
                                })
                              }
                            >
                              {copy.delete}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ENROLLMENTS (ATTENDANCE) TAB */}
      {activeTab === 'attendance' && (
        <div className="grid gap-4">
          {courses.length === 0 ? (
            <p className="exam-muted">{copy.noCourses}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-sm font-medium">
                  {copy.selectCourse}
                  <select
                    className={`${fieldClass} min-w-60`}
                    value={effectiveCourseId}
                    onChange={(e) => setSelectedCourseId(e.currentTarget.value)}
                  >
                    {courses.map((c) => (
                      <option key={c.courseId} value={c.courseId}>
                        {c.courseId} ({numbers.format(c.enrolledStudentIds.length)})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {selectedCourse && (
                <div className="grid gap-4 lg:grid-cols-2">
                  {/* Currently enrolled */}
                  <div className="grid content-start gap-2 rounded-xl border border-slate-200 bg-white p-3">
                    <h3 className="text-[var(--exam-navy)]">
                      {copy.currentlyEnrolled(
                        numbers.format(selectedCourse.enrolledStudentIds.length),
                      )}
                    </h3>
                    {filteredEnrolled.length === 0 ? (
                      <p className="exam-muted">{copy.emptyCourse}</p>
                    ) : (
                      <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto text-sm">
                        {filteredEnrolled.map((sid) => (
                          <li key={sid} className="flex items-center justify-between py-1.5">
                            <span>{sid}</span>
                            <button
                              type="button"
                              className="rounded border border-red-200 px-2 py-0.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                              disabled={disabled}
                              onClick={() =>
                                void runMutation(() =>
                                  mutateDataset({
                                    kind: 'setCourseStudents',
                                    courseId: selectedCourse.courseId,
                                    studentIds: selectedCourse.enrolledStudentIds.filter(
                                      (id) => id !== sid,
                                    ),
                                  }),
                                )
                              }
                            >
                              {copy.remove}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Available students to add */}
                  <div className="grid content-start gap-2 rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[var(--exam-navy)]">
                        {copy.availableStudents(numbers.format(filteredAvailable.length))}
                      </h3>
                      {filteredAvailable.length > 0 && filteredAvailable.length <= 50 && (
                        <button
                          type="button"
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[var(--exam-navy)] hover:bg-slate-100"
                          disabled={disabled}
                          onClick={() =>
                            void runMutation(() =>
                              mutateDataset({
                                kind: 'setCourseStudents',
                                courseId: selectedCourse.courseId,
                                studentIds: [
                                  ...selectedCourse.enrolledStudentIds,
                                  ...filteredAvailable,
                                ],
                              }),
                            )
                          }
                        >
                          + {copy.addAllShown}
                        </button>
                      )}
                    </div>
                    <input
                      type="search"
                      value={availableSearch}
                      onChange={(e) => setAvailableSearch(e.currentTarget.value)}
                      placeholder={copy.search}
                      className={`${fieldClass} w-full`}
                    />
                    {filteredAvailable.length === 0 ? (
                      <p className="exam-muted">{copy.noMatches}</p>
                    ) : (
                      <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto text-sm">
                        {filteredAvailable.slice(0, 100).map((sid) => (
                          <li key={sid} className="flex items-center justify-between py-1.5">
                            <span>{sid}</span>
                            <button
                              type="button"
                              className="rounded border border-emerald-600/40 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                              disabled={disabled}
                              onClick={() =>
                                void runMutation(() =>
                                  mutateDataset({
                                    kind: 'setCourseStudents',
                                    courseId: selectedCourse.courseId,
                                    studentIds: [...selectedCourse.enrolledStudentIds, sid],
                                  }),
                                )
                              }
                            >
                              + {copy.add}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Card>
  )
}
