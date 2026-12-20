import { useState } from 'react'
import type { ClassroomDto } from '../../shared/ipcTypes'
import { roomKey, unassigned, type Building, type CampusPlan } from '../lib/buildings'
import { classifyRoom } from '../lib/campus'
import { buildingLabel, floorLabel } from './CampusFilters'
import { Facade } from './BuildingElevation'
import { useLanguage } from './LanguageProvider'
import { Button, Input, Select } from './ui'
import styles from '../styles/buildings.module.css'

type Props = {
  rooms: ClassroomDto[]
  plan: CampusPlan
  editing?: Building
  save: (plan: CampusPlan) => void
  cancel: () => void
}
export function BuildingWizard({ rooms, plan, editing, save, cancel }: Props) {
  const { text, numbers } = useLanguage()
  const t = text.buildings
  const [step, setStep] = useState(0)
  const [name, setName] = useState(editing?.name ?? '')
  const [levels, setLevels] = useState(() =>
    (editing?.floors.length ? editing.floors : ['1', '2', '3']).map((label) => ({
      label,
      original: label,
    })),
  )
  const [query, search] = useState('')
  const [scope, filter] = useState('')
  const [picked, pick] = useState<string[]>([])
  const [target, focus] = useState('')
  const [changes, change] = useState<Record<string, string>>({})
  const floors = levels.map((l) => l.label.trim())
  const title = name.trim()
  const valid =
    title &&
    !['other', 'online'].includes(title.toLowerCase()) &&
    !plan.buildings.some(
      (b) => b.name !== editing?.name && b.name.toLowerCase() === title.toLowerCase(),
    ) &&
    floors.length &&
    floors.every((f) => f && f !== 'unknown') &&
    new Set(floors).size === floors.length
  const assigned = rooms.map((room) => {
    const id = room.classroomId
    const key = roomKey(id)
    const initial = classifyRoom(id, plan.rules)
    const destination = changes[key]
    const original = levels.find((l) => l.original === initial.floor)
    const here = destination !== undefined ? !!destination : initial.building === editing?.name
    const location = here
      ? {
          building: title,
          floor: destination
            ? floors.includes(destination)
              ? destination
              : 'unknown'
            : original?.label.trim() || 'unknown',
        }
      : destination === ''
        ? unassigned
        : initial
    return { ...room, ...location, key, id, here }
  })
  const mine = assigned.filter((r) => r.here)
  const list = assigned.filter(
    (r) =>
      (!scope || r.building === scope) && r.id.toLowerCase().includes(query.trim().toLowerCase()),
  )
  function assign(floor: string) {
    focus(floor)
    if (!picked.length) return
    change({ ...changes, ...Object.fromEntries(picked.map((key) => [key, floor])) })
    pick([])
  }
  function finish() {
    const rules = { ...plan.rules }
    for (const r of assigned)
      if (r.here || changes[r.key] !== undefined)
        rules[r.key] = { building: r.building, floor: r.floor }
    const building = { name: title, floors }
    save({
      ...plan,
      rules,
      buildings: editing
        ? plan.buildings.map((b) => (b.name === editing?.name ? building : b))
        : [...plan.buildings, building],
    })
  }
  function resize(n: number) {
    if (!Number.isInteger(n) || n < 0 || n > 500) return
    const next = levels.slice(0, n)
    let i = 1
    while (next.length < n) {
      while (next.some((l) => l.label === String(i))) i++
      next.push({ label: String(i++), original: '' })
    }
    setLevels(next)
  }
  const display = [...floors].reverse()
  if (mine.some((r) => r.floor === 'unknown')) display.push('unknown')
  return (
    <div className={styles.wizard}>
      <ol className={styles.steps}>
        {[t.info, t.assign, t.review].map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined}>
            <span>{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      <div className={styles.columns}>
        {step === 0 ? (
          <div className={styles.fields}>
            <label>
              {t.name}
              <Input id="building-name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              {t.count}
              <Input
                id="building-count"
                min={1}
                max={500}
                type="number"
                value={levels.length || ''}
                onChange={(e) => resize(Number(e.target.value))}
              />
            </label>
            <div className="flex flex-wrap gap-4">
              {[
                ['0', t.ground],
                ['-1', t.basement],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={floors.includes(key)}
                    onChange={(e) =>
                      setLevels(
                        e.target.checked
                          ? [{ label: key, original: key }, ...levels].sort(
                              (a, b) => Number(a.label) - Number(b.label),
                            )
                          : levels.filter((l) => l.label !== key),
                      )
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className={styles.levelNames}>
              {levels.map((l, i) => (
                <div className={styles.row} key={i}>
                  <Input
                    aria-label={text.campus.floor + ' ' + (i + 1)}
                    value={l.label}
                    onChange={(e) =>
                      setLevels(
                        levels.map((v, j) => (j === i ? { ...v, label: e.target.value } : v)),
                      )
                    }
                  />
                  <button
                    aria-label={t.removeFloor + ' ' + l.label}
                    onClick={() => setLevels(levels.filter((_, j) => j !== i))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button
              className="exam-text-link justify-self-start"
              onClick={() => resize(levels.length + 1)}
            >
              {t.addFloor}
            </button>
            {name && !valid && (
              <p className="text-red-700" role="alert">
                {t.invalid}
              </p>
            )}
          </div>
        ) : step === 1 ? (
          <div className={styles.fields}>
            <p>{t.select}</p>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="search"
                aria-label={text.dataEditor.search}
                placeholder={text.dataEditor.search}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <Select
                aria-label={text.campus.building}
                value={scope}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">{t.available}</option>
                {[...new Set(['other', ...assigned.map((r) => r.building)])].map((n) => (
                  <option key={n} value={n}>
                    {buildingLabel(n, text.campus)}
                  </option>
                ))}
              </Select>
            </div>
            <div className={styles.list} data-testid="assign-list">
              {list.map((r) => (
                <label key={r.id} className={styles.row}>
                  <input
                    type="checkbox"
                    aria-label={r.id}
                    checked={picked.includes(r.key)}
                    onChange={(e) =>
                      pick(
                        e.target.checked ? [...picked, r.key] : picked.filter((k) => k !== r.key),
                      )
                    }
                  />
                  <span>{r.id}</span>
                  <small>
                    {buildingLabel(r.building, text.campus)}
                    {r.building !== 'other' && ' · ' + floorLabel(r.floor, text.campus)}
                  </small>
                </label>
              ))}
              {!list.length && <p className="p-3">{text.dataEditor.noMatches}</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {t.selected} · {picked.length}
              </span>
              <Button size="sm" disabled={!picked.length} onClick={() => assign('')}>
                {t.release}
              </Button>
              {target && floors.includes(target) && (
                <Button size="sm" disabled={!picked.length} onClick={() => assign(target)}>
                  {t.move} · {target}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className={styles.fields}>
            <h3 className="type-section-title">{buildingLabel(title, text.campus)}</h3>
            <dl className={styles.review}>
              {[
                [t.count, floors.length],
                [t.assigned, mine.length],
                [
                  t.seats,
                  numbers.format(
                    mine.reduce(
                      (sum, r) => sum + (Number.isSafeInteger(r.capacity) ? r.capacity : 0),
                      0,
                    ),
                  ),
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className={styles.list}>
              {mine.map((r) => (
                <div className={styles.row} key={r.id}>
                  {r.id}
                  <small>{floorLabel(r.floor, text.campus)}</small>
                </div>
              ))}
              {!mine.length && <p className="p-3">{t.none}</p>}
            </div>
          </div>
        )}
        <div className={styles.preview} data-testid="building-preview">
          <div className={styles.roof} />
          {display.map((floor, i) => {
            const count = mine.filter((r) => r.floor === floor).length
            return (
              <button
                key={i}
                disabled={step !== 1}
                data-floor={floor}
                aria-pressed={floor === target}
                onClick={() => assign(floor)}
              >
                <span>{floorLabel(floor, text.campus)}</span>
                <Facade value={count ? 100 : 0} />
                <b>{count}</b>
              </button>
            )
          })}
          <div className={styles.base} />
          <strong>{title ? buildingLabel(title, text.campus) : t.name}</strong>
          <small>
            {t.assigned} · {mine.length}
          </small>
        </div>
      </div>
      <div className={styles.actions}>
        <Button
          onClick={() => {
            if (step) {
              pick([])
              focus('')
              setStep(step - 1)
            } else cancel()
          }}
        >
          {step ? t.back : text.dataEditor.cancel}
        </Button>
        <Button
          variant="primary"
          disabled={!valid || !!picked.length}
          onClick={() => (step === 2 ? finish() : setStep(step + 1))}
        >
          {step === 2 ? text.dataEditor.save : t.next}
        </Button>
      </div>
    </div>
  )
}
