import { groups, occupancy, type RoomUse } from '../lib/campus'
import { buildingLabel, floorLabel } from './CampusFilters'
import { useLanguage } from './LanguageProvider'
import styles from '../styles/campus.module.css'

export function usePercent() {
  const { language } = useLanguage()
  const fmt = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 })
  return (n: number | null) => (n === null ? '—' : fmt.format(n / 100))
}

export function Facade({ value }: { value: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 24" preserveAspectRatio="none">
      <rect width="120" height="24" fill="#e8eef3" />
      <rect
        width={1.2 * Math.min(100, value)}
        height="24"
        fill={value >= 75 ? '#f86709' : '#ffad63'}
      />
      <path fill="#113f63" d="M0 0H120V2H0ZM0 23H120V24H0ZM0 0H3V24H0ZM117 0H120V24H117Z" />
      {Array.from({ length: 6 }, (_, i) => (
        <g key={i} transform={'translate(' + (i * 18 + 8) + ' 6)'}>
          <rect
            width="14"
            height="13"
            rx=".7"
            fill="#103959"
            opacity={value >= ((i + 0.5) * 100) / 6 ? 0.86 : 0.28}
          />
          <path d="M7 0v13M0 4h14" stroke="white" strokeOpacity=".8" strokeWidth=".9" />
          <path d="M-1 14H15" stroke="#103959" strokeOpacity=".55" />
        </g>
      ))}
    </svg>
  )
}

export function BuildingElevation({
  name,
  rooms,
  floors = [],
  open,
}: {
  name: string
  rooms: RoomUse[]
  floors?: string[]
  open: (floor?: string) => void
}) {
  const { text } = useLanguage()
  const t = text.campus,
    pct = usePercent()
  const title = buildingLabel(name, t)
  const stat = occupancy(rooms)
  const grouped = new Map(groups(rooms, (r) => r.floor))
  const numbered = [...new Set([...floors, ...grouped.keys()])]
    .filter((f) => f !== 'unknown')
    .sort((a, b) =>
      Number.isFinite(Number(a)) && Number.isFinite(Number(b))
        ? Number(b) - Number(a)
        : b.localeCompare(a, 'en', { numeric: true }),
    )
    .map((f) => [f, grouped.get(f) ?? []] as const)
  const special = [...grouped].filter(([key]) => key === 'unknown')
  const label =
    title +
    ' · ' +
    pct(stat.percent) +
    ' · ' +
    t.occupiedLabel +
    ' ' +
    stat.occupied +
    ' / ' +
    stat.total
  return (
    <article className={styles.building} data-building={name} data-vacant={!stat.total}>
      <button className={styles.head} aria-label={label} onClick={() => open()}>
        <strong>{pct(stat.percent)}</strong>
        <span>{stat.total ? stat.occupied + ' / ' + stat.total : text.buildings.none}</span>
      </button>
      <div className={styles.tower}>
        <button className={styles.roof} aria-label={title} onClick={() => open()}>
          <svg viewBox="0 0 120 20" preserveAspectRatio="none" aria-hidden="true">
            <path d="M6 18V11H22V6H32V11H73V3H99V11H114V18" fill="#53728b" />
            <path d="M0 13H120V20H0Z" fill="#103959" />
            <path d="M5 15H115" stroke="#ff8734" strokeWidth="1.5" />
          </svg>
        </button>
        {numbered.map(([key, items]) => {
          const use = occupancy(items)
          const description =
            title +
            ' · ' +
            floorLabel(key, t) +
            ' · ' +
            pct(use.percent) +
            ' · ' +
            use.occupied +
            '/' +
            use.total
          return (
            <button
              className={styles.level}
              key={key}
              title={description}
              aria-label={description}
              data-level={key}
              onClick={() => open(key)}
            >
              <span title={key}>{key}</span>
              <Facade value={use.percent ?? 0} />
              <b>{pct(use.percent)}</b>
            </button>
          )
        })}
        {!numbered.length && (
          <button className={styles.level} aria-label={label} onClick={() => open()}>
            <span>—</span>
            <Facade value={stat.percent ?? 0} />
            <b>{pct(stat.percent)}</b>
          </button>
        )}
        <button className={styles.base} onClick={() => open()}>
          <svg viewBox="0 0 120 20" preserveAspectRatio="none" aria-hidden="true">
            <path fill="#103959" d="M0 0h120v17H0zM0 18h120v2H0z" />
            <path fill="#9eb4c4" d="M8 4h12v9H8zM24 4h12v9H24zM84 4h12v9H84zM100 4h12v9h-12z" />
            <path fill="#fff" d="M47 4h26v13H47z" />
            <path fill="#447095" d="M50 6h9v11h-9zM61 6h9v11h-9z" />
            <path d="M43 4H77" stroke="#ff8734" strokeWidth="3" />
          </svg>
          <strong>{title}</strong>
        </button>
      </div>
      <div className={styles.special}>
        {special.map(([key, items]) => (
          <button key={key} data-level={key} onClick={() => open(key)}>
            <span>{floorLabel(key, t)}</span>
            <b>{pct(occupancy(items).percent)}</b>
          </button>
        ))}
      </div>
    </article>
  )
}
