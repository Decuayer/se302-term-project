import { useCallback, useState } from 'react'
import type { ClassroomDto } from '../../shared/ipcTypes'
import {
  campusPreset,
  removeBuilding,
  roomKey,
  unassigned,
  type CampusPlan,
  type Building,
} from '../lib/buildings'
import { classifyRoom } from '../lib/campus'
import { useAppStore } from '../store/useAppStore'
import { savePlan, useCampusPlan } from '../store/locations'
import { BuildingWizard } from './BuildingWizard'
import { buildingLabel, floorLabel } from './CampusFilters'
import { useLanguage } from './LanguageProvider'
import { Button, Modal, Select, Input } from './ui'
import s from '../styles/buildings.module.css'

function Skyline() {
  return (
    <svg width="85" height="54" viewBox="0 0 85 54" aria-hidden="true">
      <path d="M2 51h81" stroke="#829bae" strokeWidth="2" />
      {[18, 36, 27].map((h, i) => (
        <g key={i} transform={'translate(' + (7 + i * 24) + ' ' + (50 - h) + ')'}>
          <rect width="22" height={h} fill="#e7f0f6" stroke="#124061" strokeWidth="2" />
          <rect x="-2" y="-4" width="26" height="4" fill={i === 1 ? '#ff822f' : '#124061'} />
          {Array.from({ length: h / 9 }, (_, j) => (
            <path
              key={j}
              d="M4 5h3m2 0h3m2 0h3"
              transform={'translate(0 ' + j * 9 + ')'}
              stroke="#396485"
              strokeWidth="4"
            />
          ))}
        </g>
      ))}
    </svg>
  )
}
type Screen = 'manage' | 'wizard' | 'preview' | 'delete' | 'restore' | 'custom' | 'unassigned'
export function BuildingManager({
  settings = false,
  updated,
}: {
  settings?: boolean
  updated?: () => void
}) {
  const { text, numbers } = useLanguage()
  const t = text.buildings
  const plan = useCampusPlan()
  const source = useAppStore((state) => state.dataset?.classrooms ?? state.lastResult?.classrooms)
  const rooms = (source ?? []).filter((r) => classifyRoom(r.classroomId).physical)
  const toast = useAppStore((state) => state.pushToast)
  const [screen, show] = useState<Screen | null>(null)
  const [editing, edit] = useState<Building>()
  const close = useCallback(() => show(null), [])
  const count = rooms.filter(
    (r) => classifyRoom(r.classroomId, plan.rules).building === 'other',
  ).length
  const total = numbers.format(count) + ' ' + t.unassigned
  const empty = !plan.buildings.length
  function save(next: CampusPlan) {
    savePlan(next)
    updated?.()
    toast('success', screen === 'preview' ? t.notice : t.saved)
    close()
  }
  function wizard(building?: Building) {
    edit(building)
    show('wizard')
  }
  const create = (
    <Button variant="primary" onClick={() => wizard()}>
      {t.create}
    </Button>
  )
  const manage = <Button onClick={() => show('manage')}>{t.manage}</Button>
  const unplaced = (
    <button className="exam-text-link" disabled={!count} onClick={() => show('unassigned')}>
      {total}
    </button>
  )
  const preset = !plan.previous ? (
    <button className={s.preset} onClick={() => show('preview')}>
      <Skyline />
      <span>
        <b>{t.preset}</b>
        <small>{t.hint}</small>
      </span>
      <span aria-hidden="true">›</span>
    </button>
  ) : (
    <div className={s.bar}>
      {!settings && <strong>{t.active}</strong>}
      <Button size="sm" onClick={() => show('custom')}>
        {t.custom}
      </Button>
      <Button size="sm" onClick={() => show('restore')}>
        {t.remove}
      </Button>
    </div>
  )
  const actions = (
    <div className={s.bar}>
      {unplaced}
      {create}
    </div>
  )
  const titles = {
    manage: t.manage,
    wizard: editing ? t.edit + ' · ' + buildingLabel(editing.name, text.campus) : t.create,
    preview: t.preview,
    delete: t.delete,
    restore: t.remove,
    custom: t.custom,
    unassigned: t.view,
  }
  return (
    <>
      {settings ? (
        <div className="grid gap-4">
          <div className={s.bar}>
            <h2 className="type-card-title">{t.title}</h2>
            {manage}
          </div>
          <p>
            {plan.previous ? t.active : empty ? t.empty : t.manual} · {t.buildingCount}{' '}
            {plan.buildings.length} · {unplaced}
          </p>
          {plan.buildings.length > 0 && (
            <div className={s.chips}>
              {plan.buildings.map((b) => (
                <button key={b.name} onClick={() => wizard(b)}>
                  {buildingLabel(b.name, text.campus)}{' '}
                  <span>
                    {b.floors.length} · {t.levels}
                  </span>
                </button>
              ))}
            </div>
          )}
          {preset}
        </div>
      ) : empty ? (
        <div className={s.empty}>
          <div>
            <h3 className="type-section-title">{t.empty}</h3>
            {unplaced}
            <div className="mt-3 flex flex-wrap gap-2">
              {create}
              {manage}
            </div>
          </div>
          {preset}
        </div>
      ) : (
        <div className={s.tools}>
          {count > 0 && unplaced}
          {manage}
        </div>
      )}
      {screen && (
        <Modal
          open
          onClose={close}
          title={titles[screen]}
          closeLabel={text.common.close}
          size="lg"
          testId="building-manager"
        >
          {screen === 'manage' ? (
            <div className="grid gap-4">
              {actions}
              <div className={s.list}>
                {plan.buildings.map((b) => (
                  <div className={s.row} key={b.name}>
                    <strong>{buildingLabel(b.name, text.campus)}</strong>
                    <small>
                      {t.levels} · {b.floors.length} · {text.classrooms} ·{' '}
                      {
                        rooms.filter(
                          (r) => classifyRoom(r.classroomId, plan.rules).building === b.name,
                        ).length
                      }
                    </small>
                    <Button size="sm" onClick={() => wizard(b)}>
                      {t.edit}
                    </Button>
                    <button
                      aria-label={t.delete + ' · ' + b.name}
                      onClick={() => {
                        edit(b)
                        show('delete')
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {empty && <p className="p-3">{t.empty}</p>}
              </div>
              {preset}
            </div>
          ) : screen === 'wizard' ? (
            <BuildingWizard
              rooms={rooms}
              editing={editing}
              plan={plan}
              save={save}
              cancel={close}
            />
          ) : screen === 'preview' || screen === 'unassigned' ? (
            <AssignmentPreview
              rooms={rooms}
              plan={plan}
              preset={screen === 'preview'}
              save={save}
              cancel={close}
              create={() => wizard()}
            />
          ) : (
            <div className="grid gap-5">
              <p>
                {screen === 'delete'
                  ? editing?.name + ' · ' + t.confirm
                  : screen === 'restore'
                    ? t.restore
                    : t.switchHint}
              </p>
              <div className={s.actions}>
                <Button onClick={close}>{text.dataEditor.cancel}</Button>
                <Button
                  variant="primary"
                  onClick={() =>
                    save(
                      screen === 'delete'
                        ? removeBuilding(plan, editing!.name, rooms)
                        : screen === 'restore'
                          ? plan.previous!
                          : { buildings: plan.buildings, rules: plan.rules },
                    )
                  }
                >
                  {titles[screen]}
                </Button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  )
}

function AssignmentPreview({
  rooms,
  plan,
  preset,
  save,
  cancel,
  create,
}: {
  rooms: ClassroomDto[]
  plan: CampusPlan
  preset: boolean
  save: (next: CampusPlan) => void
  cancel: () => void
  create: () => void
}) {
  const { text } = useLanguage()
  const t = text.buildings
  const [draft, setDraft] = useState(() => (preset ? campusPreset(rooms, plan) : plan))
  const [query, search] = useState('')
  const [scope, setScope] = useState('')
  const list = rooms
    .filter((r) => preset || classifyRoom(r.classroomId, plan.rules).building === 'other')
    .map(({ classroomId: id }) => ({ id, ...classifyRoom(id, draft.rules) }))
  const matched = list.filter((r) => r.building !== 'other').length
  function update(id: string, building: string, floor = 'unknown') {
    setDraft({
      ...draft,
      rules: {
        ...draft.rules,
        [roomKey(id)]: building === 'other' ? unassigned : { building, floor },
      },
    })
  }
  return (
    <div className="grid gap-3">
      {preset && (
        <div className={s.banner}>
          <Skyline />
          <div>
            <strong>{t.active}</strong>
            <small>{draft.buildings.map((b) => b.name).join(' · ')}</small>
          </div>
        </div>
      )}
      <div className={s.bar}>
        <Input
          type="search"
          className="max-w-48"
          placeholder={text.dataEditor.search}
          aria-label={text.dataEditor.search}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button
          className="exam-text-link"
          aria-pressed={scope === 'yes'}
          onClick={() => setScope(scope === 'yes' ? '' : 'yes')}
        >
          {t.matched} · {matched}
        </button>
        <button
          className="exam-text-link"
          aria-pressed={scope === 'no'}
          onClick={() => setScope(scope === 'no' ? '' : 'no')}
        >
          {list.length - matched} {t.unassigned}
        </button>
      </div>
      <div className={s.assignments}>
        {list
          .filter(
            (r) =>
              r.id.toLowerCase().includes(query.trim().toLowerCase()) &&
              (!scope || (scope === 'yes') === (r.building !== 'other')),
          )
          .map((r) => {
            const floors = draft.buildings.find((b) => b.name === r.building)?.floors ?? []
            return (
              <div key={r.id}>
                <b>{r.id}</b>
                <Select
                  aria-label={r.id + ' · ' + text.campus.building}
                  value={r.building}
                  onChange={(e) => update(r.id, e.target.value)}
                >
                  <option value="other">{text.campus.other}</option>
                  {draft.buildings.map((b) => (
                    <option key={b.name} value={b.name}>
                      {buildingLabel(b.name, text.campus)}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label={r.id + ' · ' + text.campus.floor}
                  disabled={!floors.length}
                  value={r.floor}
                  onChange={(e) => update(r.id, r.building, e.target.value)}
                >
                  <option value="unknown">{text.campus.unknown}</option>
                  {floors.map((f) => (
                    <option key={f} value={f}>
                      {floorLabel(f, text.campus)}
                    </option>
                  ))}
                </Select>
              </div>
            )
          })}
      </div>
      <div className={s.actions}>
        <Button onClick={cancel}>{text.dataEditor.cancel}</Button>
        {!preset && <Button onClick={create}>{t.create}</Button>}
        <Button variant="primary" disabled={!preset && !matched} onClick={() => save(draft)}>
          {preset ? t.apply : text.dataEditor.save}
        </Button>
      </div>
    </div>
  )
}
