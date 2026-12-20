import { BuildingManager } from '../components/BuildingManager'
import { useCampusPlan } from '../store/locations'
import Head from 'next/head'
import { useMemo, useState } from 'react'
import { scheduleDate } from '../../core/config/examPeriod'
import type { ScheduleDto } from '../../shared/ipcTypes'
import { BuildingElevation, usePercent } from '../components/BuildingElevation'
import { CampusCharts } from '../components/CampusCharts'
import {
  CampusFilters,
  useCampusFilters,
  buildingLabel,
  floorLabel,
} from '../components/CampusFilters'
import { EmptyState } from '../components/EmptyState'
import { useLanguage } from '../components/LanguageProvider'
import { Card, FormField, Modal, PageLayout, Select } from '../components/ui'
import { campusReport, occupancy, type RoomUse } from '../lib/campus'
import { useAppStore } from '../store/useAppStore'
import styles from '../styles/campus.module.css'

export default function Overview() {
  const { text, numbers } = useLanguage()
  const schedule = useAppStore((s) => s.schedule)
  const data = useAppStore((s) => s.dataset)
  const status = useAppStore((s) => s.importStatus)

  const totals = [
    ['students', data?.studentIds.length],
    ['courses', data?.courses.length],
    ['classrooms', data?.classrooms.length],
  ] as const
  return (
    <>
      <Head>
        <title>{text.overview + ' - Exam Scheduler'}</title>
      </Head>
      <PageLayout
        title={text.overview}

        actions={
          <div className={styles.totals}>
            {totals.map(([id, n]) => (
              <span key={id}>
                {text[id]} <b>{numbers.format(n ?? status?.[id].recordCount ?? 0)}</b>
              </span>
            ))}
          </div>
        }
      >
        {schedule ? (
          <Campus schedule={schedule} />
        ) : (
          <>
            <Card>
              <BuildingManager settings />
            </Card>
            <EmptyState title={text.dailyView.noSchedule} message={text.dailyView.realEmpty} />
          </>
        )}
      </PageLayout>
    </>
  )
}

function Campus({ schedule }: { schedule: ScheduleDto }) {
  const { language, text, numbers } = useLanguage()
  const t = text.campus
  const pct = usePercent()
  const data = useAppStore((s) => s.dataset)
  const rooms = useAppStore((s) => s.lastResult?.classrooms)
  const [day, setDay] = useState(0)
  const [slot, setSlot] = useState(0)
  const [selection, select] = useState<{ building: string; floor?: string } | null>(null)
  const view = useCampusFilters(schedule)
  const { filters } = view
  const updated = () => view.setFilters({ ...filters, building: '', floor: '' })
  const filtered = Boolean(filters.query.trim() || filters.prefix)
  const report = useMemo(
    () =>
      campusReport(
        rooms ?? data?.classrooms ?? [],
        schedule,
        day,
        slot,
        filters,
        data ?? undefined,
        view.rules,
      ),
    [rooms, data, schedule, day, slot, filters, view.rules],
  )
  const plan = useCampusPlan()
  const configured = plan.buildings.filter(
    (b) =>
      (!filters.building || b.name === filters.building) &&
      (!filters.floor ||
        b.floors.includes(filters.floor) ||
        report.list.some((r) => r.building === b.name)),
  )
  const { stats, buildings, invalid, list, collisions } = report
  const single = buildings.find((b) => b.name === configured[0]?.name) ?? occupancy([])
  const date = scheduleDate(schedule, day, language, 'full')
  const time = schedule.period?.slotLabels[slot] ?? text.unavailable
  const unknown = list.filter((r) => r.physical && r.capacity === null)
  const over = list.filter((r) => r.physical && r.capacity !== null && r.students.size > r.capacity)
  const conflicts = list.filter((r) => r.physical && r.courses.size > 1)
  const names = (items: RoomUse[]) => items.flatMap((r) => r.ids).join(', ')
  const metrics = [
    [t.scheduled, report.scheduled],
    [t.active, report.active],
    [t.students, report.students],
    [t.participating, report.participating],
    [t.occupied, stats.occupied],
    [t.free, stats.free],
    [t.rooms, pct(stats.percent)],
    [t.seats, pct(stats.seats)],
  ] as const
  const focus = list.filter(
    (r) => r.building === selection?.building && (!selection.floor || r.floor === selection.floor),
  )
  const detail = occupancy(focus)
  const shown = focus.filter((r) => !filtered || report.matching.has(r.key))
  const title = selection
    ? [buildingLabel(selection.building, t), selection.floor && floorLabel(selection.floor, t)]
        .filter(Boolean)
        .join(' · ')
    : ''
  return (
    <>
      <Card>
        <div className={styles.controls}>
          <FormField label={t.date} htmlFor="campus-date">
            <Select id="campus-date" value={day} onChange={(e) => setDay(Number(e.target.value))}>
              {Array.from({ length: schedule.daysCount }, (_, d) => (
                <option key={d} value={d}>
                  {scheduleDate(schedule, d, language, 'full')}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t.session} htmlFor="campus-slot">
            <Select id="campus-slot" value={slot} onChange={(e) => setSlot(Number(e.target.value))}>
              {schedule.period?.slotLabels.map((label, i) => (
                <option key={i} value={i}>
                  {label}
                </option>
              ))}
            </Select>
          </FormField>
          <CampusFilters {...view} overview />
        </div>
        <dl className={styles.metrics} aria-live="polite">
          {metrics.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{typeof value === 'number' ? numbers.format(value) : value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {(collisions.size > 0 ||
        invalid.length > 0 ||
        unknown.length > 0 ||
        over.length > 0 ||
        conflicts.length > 0) && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"
        >
          {collisions.size > 0 && (
            <p>
              {t.collisions} · {collisions.size}
            </p>
          )}
          {invalid.length > 0 && (
            <p>
              {t.invalid} ({invalid.length}) ·{' '}
              {invalid.map((a) => a.courseId + ' / ' + a.classroomId).join(', ')}
            </p>
          )}
          {unknown.length > 0 && (
            <p>
              {t.unknownCap} · {names(unknown)}
            </p>
          )}
          {over.length > 0 && (
            <p>
              {t.over} · {names(over)}
            </p>
          )}
          {conflicts.length > 0 && (
            <p>
              {t.conflict} · {names(conflicts)}
            </p>
          )}
        </div>
      )}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="type-card-title">{t.architecture}</h2>
          </div>
          {plan.buildings.length > 0 && <BuildingManager updated={updated} />}
        </div>
        {!plan.buildings.length && <BuildingManager updated={updated} />}
        <div className={styles.campus} data-count={configured.length}>
          {configured.map((b) => {
            const items = buildings.find((group) => group.name === b.name)?.items ?? []

            return (
              <BuildingElevation
                key={b.name}
                name={b.name}
                floors={filters.floor ? [filters.floor] : b.floors}
                rooms={items}
                open={(floor) => select({ building: b.name, floor })}
              />
            )
          })}
          {configured.length === 1 && (
            <div className={styles.breakdown}>
              <h3 className="type-card-title">{buildingLabel(configured[0].name, t)}</h3>
              <span>
                {t.occupied} <b>{single.occupied}</b>
              </span>
              <span>
                {t.free} <b>{single.free}</b>
              </span>
              <span>
                {t.seats} <b>{pct(single.seats)}</b>
              </span>
            </div>
          )}
        </div>
        <div className={styles.footer}>
          <div className={styles.period} title={t.periodHint}>
            {t.period} <strong>{pct(report.period)}</strong>
          </div>
          {buildings
            .filter((b) => b.name === 'other')
            .map((b) => (
              <button
                key={b.name}
                data-testid="unassigned-detail"
                className="exam-text-link"
                onClick={() => select({ building: b.name })}
              >
                {t.other} · {b.occupied} / {b.total}
              </button>
            ))}
          {filtered && (
            <span>
              {t.matched}{' '}
              <b>{report.buildings.reduce((sum, b) => sum + (b.total ? b.matched : 0), 0)}</b>
            </span>
          )}
          <span>
            {t.occupiedLabel} / {t.total}{' '}
            <b>
              {stats.occupied} / {stats.total}
            </b>
          </span>
          <span>
            {t.seats}{' '}
            <b>
              {numbers.format(stats.assigned)} /{' '}
              {stats.capacity === null ? '—' : numbers.format(stats.capacity)}
            </b>
          </span>
          {buildings
            .filter((b) => !b.total)
            .map((b) => (
              <button
                key={b.name}
                className="exam-text-link"
                onClick={() => select({ building: b.name })}
              >
                {t.online} · {new Set(b.items.flatMap((r) => [...r.courses.keys()])).size}
              </button>
            ))}
        </div>
      </Card>
      <CampusCharts {...{ schedule, report, day, slot, filtered, setDay, setSlot }} />
      <Modal
        open={!!selection}
        onClose={() => select(null)}
        closeLabel={text.close}
        size="lg"
        title={title}
        description={date + ' · ' + time}
        testId="campus-details"
      >
        {detail.total > 0 && (
          <div className={styles.summary}>
            <span>
              {t.rooms}{' '}
              <b>
                {detail.occupied} / {detail.total} · {pct(detail.percent)}
              </b>
            </span>
            <span>
              {t.seats} <b>{pct(detail.seats)}</b>
            </span>
          </div>
        )}
        {filtered && <p className="type-caption">{t.scope}</p>}
        {shown.length === 0 ? (
          <p className="exam-muted">{t.empty}</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                {[
                  text.courseView.room,
                  text.courseView.code,
                  text.students,
                  t.capacity,
                  t.remaining,
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const capacity = r.physical ? r.capacity : null
                const exceeded = capacity !== null && r.students.size > capacity
                return (
                  <tr key={r.key}>
                    <td>
                      <b>{r.ids.join(' / ')}</b>
                      <small>{r.physical ? floorLabel(r.floor, t) : 'ONLINE'}</small>
                    </td>
                    <td>
                      {[...r.courses].map(([code, ids]) => (
                        <div key={code}>
                          {code}
                          {r.courses.size > 1 && ' (' + ids.size + ')'}
                        </div>
                      ))}
                      <small data-busy={r.courses.size > 0}>
                        {exceeded ? t.over : r.courses.size ? t.occupiedLabel : t.freeLabel}
                      </small>
                    </td>
                    <td>{r.students.size}</td>
                    <td>{capacity ?? '—'}</td>
                    <td>{capacity === null ? '—' : Math.max(0, capacity - r.students.size)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Modal>
    </>
  )
}
