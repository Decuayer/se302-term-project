import Head from 'next/head'
import { FileStatusCard } from '../components/FileStatusCard'
import { useLanguage } from '../components/LanguageProvider'
import { PageHeader } from '../components/PageHeader'
import { importCategories } from '../content/messages'
import { DemoModeControl } from '../demo/DemoControls'
import { DemoImportPage } from '../demo/DemoImportPage'
import { useDemo } from '../demo/DemoProvider'
import { useImportStatus } from '../store/useImportStatus'

export default function ImportPage() {
  const { text } = useLanguage()
  const { demo } = useDemo()

  return (
    <>
      <Head>
        <title>{`${text.importData} - Exam Studio`}</title>
      </Head>
      <PageHeader title={text.importData} subtitle={text.importSubtitle} />
      <DemoModeControl />
      {demo ? <DemoImportPage /> : <RealImportData />}
    </>
  )
}

function RealImportData() {
  const { text } = useLanguage()
  const { status, loadFailed } = useImportStatus()

  return (
    <>
      <p id="import-file-availability" className="exam-muted mb-2">
        {text.pickerUnavailable}
      </p>
      {loadFailed && status === null && (
        <p className="exam-muted mb-3" role="status">
          {text.importUnavailable}
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {importCategories.map((category) => (
          <FileStatusCard
            key={category}
            category={category}
            state={status?.[category]}
            availabilityId="import-file-availability"
          />
        ))}
      </div>
      <section className="exam-panel exam-glass mt-6">
        <h2>{text.schedulingSetup}</h2>
        <p className="exam-muted">{text.schedulingUnavailable}</p>
      </section>
    </>
  )
}
