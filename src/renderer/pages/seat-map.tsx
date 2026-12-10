import Head from 'next/head'
import { useLanguage } from '../components/LanguageProvider'
import { PageHeader } from '../components/PageHeader'
import { seatMapSample as sample } from '../content/seatMapSample'
import styles from '../styles/seatMap.module.css'

const messages = {
  en: {
    title: 'Classroom Seat Map',
    subtitle: 'View the seating plan for a single exam.',
    sampleNotice: 'M2 prototype · Fictional classroom, exam and student data.',
    print: 'Print seat map',
    layout: 'Layout type',
    course: 'Course',
    exam: 'Exam',
    time: 'Time',
    total: 'Total seats',
    students: 'Students seated',
    occupied: 'Occupied',
    empty: 'Empty',
    emptySeats: 'Empty seats',
    seating: 'Seating arrangement',
    front: 'Front of room',
    row: (label: string) => `Row ${label}`,
  },
  tr: {
    title: 'Sınıf Oturma Planı',
    subtitle: 'Bir sınavın oturma düzenini görüntüleyin.',
    sampleNotice: 'M2 prototipi · Sınıf, sınav ve öğrenci verileri örnektir.',
    print: 'Oturma planını yazdır',
    layout: 'Yerleşim türü',
    course: 'Ders',
    exam: 'Sınav',
    time: 'Saat',
    total: 'Toplam koltuk',
    students: 'Yerleşen öğrenci',
    occupied: 'Dolu',
    empty: 'Boş',
    emptySeats: 'Boş koltuk',
    seating: 'Oturma düzeni',
    front: 'Sınıfın önü',
    row: (label: string) => `${label} sırası`,
  },
}

const totalSeats = sample.rows.reduce((total, row) => total + row.students.length, 0)
const studentsSeated = sample.rows.reduce(
  (total, row) => total + row.students.filter((student) => student !== null).length,
  0,
)

export default function SeatMapPage() {
  const { language, numbers } = useLanguage()
  const text = messages[language]
  const details = [
    { label: text.layout, value: sample.layout[language] },
    { label: text.course, value: `${sample.courseCode} · ${sample.course[language]}` },
    { label: text.exam, value: sample.exam[language] },
    { label: text.time, value: sample.time },
  ]
  const counts = [
    { label: text.total, value: totalSeats },
    { label: text.students, value: studentsSeated },
    { label: text.emptySeats, value: totalSeats - studentsSeated },
  ]

  return (
    <div className={styles.page}>
      <Head>
        <title>{`${text.title} - Exam Scheduler`}</title>
      </Head>
      <div className={styles.header}>
        <PageHeader title={text.title} subtitle={text.subtitle} />
        <button
          type="button"
          className={`exam-primary-action ${styles.printButton}`}
          onClick={() => window.print()}
        >
          {text.print}
        </button>
      </div>

      <section
        className={`exam-glass exam-panel ${styles.overview}`}
        aria-labelledby="seat-map-room"
      >
        <div>
          <h2 id="seat-map-room">{sample.classroom[language]}</h2>
          <p className={styles.notice}>{text.sampleNotice}</p>
        </div>
        <dl className={styles.details}>
          {details.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <dl className={styles.counts}>
          {counts.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{numbers.format(value)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        className={`exam-glass exam-panel ${styles.seating}`}
        aria-labelledby="seat-map-heading"
      >
        <div className="exam-panel-heading">
          <h2 id="seat-map-heading">{text.seating}</h2>
          <ul className={styles.legend}>
            <li>
              <span className={styles.swatch} data-status="occupied" aria-hidden="true" />
              {text.occupied}
            </li>
            <li>
              <span className={styles.swatch} data-status="empty" aria-hidden="true" />
              {text.empty}
            </li>
          </ul>
        </div>
        <div className={styles.scroller} role="region" aria-label={text.seating} tabIndex={0}>
          <div className={styles.map}>
            <p className={styles.front}>{text.front}</p>
            <ul className={styles.rows}>
              {sample.rows.map(({ label, students }) => (
                <li key={label}>
                  <ol className={styles.row} aria-label={text.row(label)}>
                    {students.map((student, index) => {
                      const seat = `${label}${index + 1}`
                      const occupied = student !== null
                      return (
                        <li
                          key={seat}
                          className={styles.seat}
                          data-status={occupied ? 'occupied' : 'empty'}
                          data-aisle-start={index === students.length / 2 ? '' : undefined}
                        >
                          <span className={styles.seatLabel}>{seat}</span>
                          {occupied && <span className="sr-only">{text.occupied} · </span>}
                          <span className={styles.seatName}>{student ?? text.empty}</span>
                        </li>
                      )
                    })}
                  </ol>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}
