import Head from 'next/head'
import { useRef, useState } from 'react'
import { DEFAULT_SCHEDULER_CONFIG } from '../../core/config/defaults'
import type { InputCategory } from '../../shared/ipcTypes'
import { DataEditorPanel } from '../components/DataEditorPanel'
import { FileStatusCard } from '../components/FileStatusCard'
import { useLanguage } from '../components/LanguageProvider'
import { Alert, Button, Card, CardHeader, FormField, PageLayout, Select } from '../components/ui'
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
      <PageLayout title={text.importData} description={text.importSubtitle}>
        <DemoModeControl />
        {demo ? <DemoImportPage /> : <RealImportData />}
      </PageLayout>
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
    <div className="grid w-full min-w-0 gap-5">
      <p id="import-file-availability" className="type-small text-[var(--color-ink-muted)]">
        {text.pickerHint}
      </p>
      {failure && status === null && (
        <Alert variant="info" role="status" message={text.importStatusFailure[failure]} />
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-tour="import-cards">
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
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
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
        </Button>
      </div>
      <div ref={editorAnchor}>{editorOpen && <DataEditorPanel initialTab={editorTab} />}</div>
      <SchedulingSetup ready={importCategories.every((id) => status?.[id].status === 'accepted')} />
    </div>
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
    <Card data-tour="generate-schedule">
      <CardHeader title={text.schedulingSetup} />
      <div className="flex flex-wrap items-end gap-4">
        <FormField label={text.days} htmlFor="schedule-days" className="w-44">
          <Select
            id="schedule-days"
            value={days}
            disabled={running}
            onChange={(event) => setPeriod(Number(event.currentTarget.value), slots)}
          >
            {Array.from({ length: maxDays }, (_, index) => (
              <option key={index + 1} value={index + 1}>
                {numbers.format(index + 1)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={text.slots} htmlFor="schedule-slots" className="w-44">
          <Select
            id="schedule-slots"
            value={slots}
            disabled={running}
            onChange={(event) => setPeriod(days, Number(event.currentTarget.value))}
          >
            {Array.from({ length: maxSlots }, (_, index) => (
              <option key={index + 1} value={index + 1}>
                {numbers.format(index + 1)}
              </option>
            ))}
          </Select>
        </FormField>
        <Button
          variant="primary"
          size="md"
          loading={running}
          disabled={!ready || running || importing}
          onClick={() => void run()}
        >
          {text.generate}
        </Button>
      </div>
      {!ready && (
        <p className="type-small text-[var(--color-ink-muted)]">{text.schedulingPrerequisite}</p>
      )}
    </Card>
  )
}
