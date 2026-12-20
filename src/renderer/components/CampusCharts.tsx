import type { ScheduleDto } from '../../shared/ipcTypes'
import { scheduleDate } from '../../core/config/examPeriod'
import type { campusReport } from '../lib/campus'
import styles from '../styles/campus.module.css'
import { buildingLabel } from './CampusFilters'
import { usePercent } from './BuildingElevation'
import { useLanguage } from './LanguageProvider'
import { Card } from './ui'

type Props = {
  schedule: ScheduleDto
  report: ReturnType<typeof campusReport>
  day: number
  slot: number
  filtered: boolean
  setDay: (day: number) => void
  setSlot: (slot: number) => void
}
export function CampusCharts({ schedule, report, day, slot, filtered, setDay, setSlot }: Props) {
  const { text, language, numbers } = useLanguage()
  const t = text.campus
  const pct = usePercent()
  function trend(key: 'exams' | 'students', title: string) {
    const max = Math.max(1, ...report.dates.map((d) => d[key]))
    return (
      <Card>
        <h3 className="type-card-title">{title}</h3>
        <div className={styles.trend}>
          {report.dates.map((item, i) => (
            <button
              type="button"
              key={i}
              aria-pressed={day === i}
              onClick={() => setDay(i)}
              title={scheduleDate(schedule, i, language, 'full')}
            >
              <b>{numbers.format(item[key])}</b>
              <i style={{ height: (80 * item[key]) / max }} />
              <span>{scheduleDate(schedule, i, language, 'tab')}</span>
            </button>
          ))}
        </div>
      </Card>
    )
  }
  return (
    <div className={styles.charts}>
      {trend('exams', t.byDate)}
      {trend('students', t.attendance)}
      <Card>
        <h3 className="type-card-title">{t.byBuilding}</h3>
        <div className={styles.legend}>
          <span>{filtered ? t.matched : t.occupiedLabel}</span>
          {filtered && <span>{t.outside}</span>}
          <span>{t.freeLabel}</span>
        </div>
        {report.buildings
          .filter((b) => b.total)
          .map((b) => (
            <div key={b.name} className={styles.bar}>
              <span>{buildingLabel(b.name, t)}</span>
              <div>
                <i style={{ width: (b.matched * 100) / b.total + '%' }} />
                <i style={{ width: ((b.occupied - b.matched) * 100) / b.total + '%' }} />
              </div>
              <b>
                {b.matched} / {filtered && <>{b.occupied - b.matched} / </>}
                {b.free}
              </b>
            </div>
          ))}
        {!report.stats.total && <p>{text.unavailable}</p>}
      </Card>
      <Card>
        <h3 className="type-card-title">
          {filtered ? t.matchedRate : t.bySession} · {scheduleDate(schedule, day, language)}
        </h3>
        {report.sessions.map((value, i) => (
          <button
            key={i}
            className={styles.bar}
            aria-pressed={slot === i}
            onClick={() => setSlot(i)}
          >
            <span>{schedule.period?.slotLabels[i]}</span>
            <div>
              <i style={{ width: (value ?? 0) + '%' }} />
            </div>
            <b>{pct(value)}</b>
          </button>
        ))}
      </Card>
    </div>
  )
}
