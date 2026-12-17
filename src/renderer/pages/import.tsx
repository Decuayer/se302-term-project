import Head from 'next/head'
import { useRef, useState } from 'react'
import { DEFAULT_SCHEDULER_CONFIG } from '../../core/config/defaults'
import type { InputCategory } from '../../shared/ipcTypes'
import { DataEditorPanel } from '../components/DataEditorPanel'
import { FileStatusCard } from '../components/FileStatusCard'
import { useLanguage } from '../components/LanguageProvider'
import { PageHeader } from '../components/PageHeader'
import { importCategories } from '../content/messages'
import { DemoModeControl } from '../demo/DemoControls'
import { DemoImportPage } from '../demo/DemoImportPage'
import { useDemo } from '../demo/DemoProvider'
import { useAppStore } from '../store/useAppStore'
import { useImportStatus } from '../store/useImportStatus'

export default function ImportPage() {
  const { text } = useLanguage()
  const { demo } = useDemo()

  return (
    <>
      <Head>
        <title>{`${text.importData} - Exam Scheduler`}</title>
      </Head>
      <PageHeader title={text.importData} subtitle={text.importSubtitle} />
      <DemoModeControl />
      {demo ? <DemoImportPage /> : <RealImportData />}
    </>
  )
}

function RealImportData() {
  const { language, text } = useLanguage()
  const { status, failure } = useImportStatus()
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorTab, setEditorTab] = useState<InputCategory>('students')
  const editorAnchor = useRef<HTMLDivElement>(null)
  const hasAnyAccepted = importCategories.some((id) => status?.[id].status === 'accepted')

  const openEditorFor = (category?: InputCategory) => {
    if (category) setEditorTab(category)
    setEditorOpen(true)
    requestAnimationFrame(() => {
      editorAnchor.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <>
      <p id="import-file-availability" className="exam-muted mb-2">
        {text.pickerHint}
      </p>
      {failure && status === null && (
        <p className="exam-muted mb-3" role="status">
          {text.importStatusFailure[failure]}
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {importCategories.map((category) => (
          <FileStatusCard
            key={category}
            category={category}
            state={status?.[category]}
            availabilityId="import-file-availability"
            onEditData={() => openEditorFor(category)}
          />
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="exam-secondary-action"
          onClick={() => {
            if (editorOpen) setEditorOpen(false)
            else openEditorFor()
          }}
        >
          {editorOpen
            ? language === 'tr'
              ? 'Veri Düzenleyiciyi Gizle'
              : 'Hide Data Editor'
            : hasAnyAccepted
              ? language === 'tr'
                ? 'İçe Aktarılan Verileri Düzenle'
                : 'Edit Imported Data'
              : language === 'tr'
                ? 'Manuel Veri Düzenleyiciyi Aç'
                : 'Open Manual Data Editor'}
        </button>
      </div>
      <div ref={editorAnchor}>{editorOpen && <DataEditorPanel initialTab={editorTab} />}</div>
      <SchedulingSetup ready={importCategories.every((id) => status?.[id].status === 'accepted')} />
    </>
  )
}

function SchedulingSetup({ ready }: { ready: boolean }) {
  const { text, numbers } = useLanguage()
  const days = useAppStore((state) => state.daysCount)
  const slots = useAppStore((state) => state.slotsPerDay)
  const running = useAppStore((state) => state.running)
  const importing = useAppStore((state) => state.importing)
  const settings = useAppStore((state) => state.settings)
  const setPeriod = useAppStore((state) => state.setPeriod)
  const run = useAppStore((state) => state.runScheduler)
  const maxDays = Math.max(
    DEFAULT_SCHEDULER_CONFIG.relaxation.maxDaysCount,
    settings.relaxation.maxDaysCount,
  )
  const maxSlots = Math.max(
    DEFAULT_SCHEDULER_CONFIG.relaxation.maxSlotsPerDay,
    settings.relaxation.maxSlotsPerDay,
  )

  return (
    <section className="exam-panel exam-glass mt-6">
      <h2>{text.schedulingSetup}</h2>
      <div className="flex flex-wrap items-end gap-3">
        {[
          {
            label: text.days,
            value: days,
            max: maxDays,
            change: (value: number) => setPeriod(value, slots),
          },
          {
            label: text.slots,
            value: slots,
            max: maxSlots,
            change: (value: number) => setPeriod(days, value),
          },
        ].map(({ label, value, max, change }) => (
          <label key={label} className="grid gap-1">
            {label}
            <select
              className="min-h-11 rounded-md border border-slate-500 bg-white px-3 py-2"
              value={value}
              disabled={running}
              onChange={(event) => change(Number(event.currentTarget.value))}
            >
              {Array.from({ length: max }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {numbers.format(index + 1)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          type="button"
          className="exam-primary-action"
          disabled={!ready || running || importing}
          onClick={() => void run()}
        >
          {text.generate}
        </button>
      </div>
      {!ready && <p className="exam-muted">{text.schedulingPrerequisite}</p>}
    </section>
  )
}
