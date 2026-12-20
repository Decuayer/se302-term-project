import Head from 'next/head'
import { useRef, useState } from 'react'
import type { InputCategory } from '../../shared/ipcTypes'
import { DataEditorPanel } from '../components/DataEditorPanel'
import { FileStatusCard } from '../components/FileStatusCard'
import { useLanguage } from '../components/LanguageProvider'
import { Alert, Button, LinkButton, PageLayout } from '../components/ui'
import { importCategories } from '../content/messages'
import { useImportStatus } from '../store/useImportStatus'

export default function ImportPage() {
  const { text } = useLanguage()

  return (
    <>
      <Head>
        <title>{`${text.importData} - Exam Scheduler`}</title>
      </Head>
      <PageLayout title={text.importData} description={text.importSubtitle}>
        <RealImportData />
      </PageLayout>
    </>
  )
}

function RealImportData() {
  const { text } = useLanguage()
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
            ? text.importActions.hideEditor
            : hasAnyAccepted
              ? text.importActions.editImportedData
              : text.importActions.openManualEditor}
        </Button>
      </div>
      <div ref={editorAnchor}>{editorOpen && <DataEditorPanel initialTab={editorTab} />}</div>
      {importCategories.every((id) => status?.[id].status === 'accepted') && (
        <LinkButton href="/daily" variant="primary">
          {text.finish}
        </LinkButton>
      )}
    </div>
  )
}
