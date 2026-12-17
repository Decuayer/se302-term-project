import { useRef, useState } from 'react'
import type { ImportFileState } from '../../shared/ipcTypes'
import { localizeBackendMessage } from '../lib/localizeError'
import { useAppStore } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'

interface FileStatusCardProps {
  category: ImportFileState['category']
  state?: ImportFileState
  availabilityId: string
  showHeading?: boolean
  onEditData?: () => void
  demoActions?: {
    busy: boolean
    statusLabel?: string
    choose: () => void
    remove: () => void
  }
}

export function FileStatusCard({
  category,
  state,
  availabilityId,
  showHeading = true,
  onEditData,
  demoActions,
}: FileStatusCardProps) {
  const { language, text, numbers } = useLanguage()
  const importFile = useAppStore((store) => store.importFile)
  const removeFile = useAppStore((store) => store.removeFile)
  const ipcBusy = useAppStore((store) => store.running || store.importing)
  const fileInput = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const accepted = state?.status === 'accepted'
  const disabled = demoActions ? demoActions.busy : ipcBusy

  async function perform(action: () => Promise<void>, failure: string) {
    setError(null)
    try {
      await action()
    } catch (error) {
      setError(error instanceof Error ? `${failure} ${error.message}` : failure)
    }
  }

  function select(file: File | undefined) {
    if (!file || disabled) return
    void perform(async () => {
      const filePath = window.api?.getPathForFile(file)
      if (!filePath) throw new Error(text.pickerUnavailable)
      await importFile(category, filePath)
    }, text.importFailed)
  }

  async function remove() {
    if (demoActions) {
      demoActions.remove()
      return
    }

    await perform(() => removeFile(category), text.removeFailed)
  }

  return (
    <div
      className="exam-file-card"
      data-category={category}
      onDragOver={(event) => {
        if (!demoActions && event.dataTransfer.types.includes('Files')) event.preventDefault()
      }}
      onDrop={(event) => {
        if (demoActions || !event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        if (event.dataTransfer.files.length === 1) select(event.dataTransfer.files[0])
        else if (!disabled) setError(text.chooseOneFile)
      }}
    >
      {showHeading && <h2>{text[category]}</h2>}
      <p className="exam-muted">{text.formatHints[category]}</p>
      <p className="exam-status" role="status" data-status={state?.status}>
        {demoActions?.statusLabel ?? (state ? text.status[state.status] : text.statusUnavailable)}
        {accepted && ` · ${numbers.format(state.recordCount)} ${text.records}`}
      </p>
      {state?.filePath && <p className="exam-muted">{state.filePath.split(/[/\\]/).at(-1)}</p>}
      {state && state.issues.length > 0 && (
        <ul className="exam-file-issues">
          {state.issues.map((issue, index) => (
            <li key={index} className="text-sm" data-severity={issue.severity}>
              {issue.fileName}
              {issue.lineNumber !== null && `:${issue.lineNumber}`} ·{' '}
              {localizeBackendMessage(issue.message, language)}
            </li>
          ))}
        </ul>
      )}
      <div className="exam-file-actions">
        {!demoActions && (
          <input
            ref={fileInput}
            type="file"
            accept=".csv"
            hidden
            onChange={(event) => {
              select(event.currentTarget.files?.[0])
              event.currentTarget.value = ''
            }}
          />
        )}
        <button
          type="button"
          className="exam-secondary-action"
          aria-describedby={availabilityId}
          disabled={disabled}
          onClick={demoActions?.choose ?? (() => fileInput.current?.click())}
        >
          {state?.filePath ? text.replace : text.choose}
        </button>
        {accepted && onEditData && !demoActions && (
          <button
            type="button"
            className="exam-secondary-action"
            onClick={onEditData}
            disabled={disabled}
          >
            {language === 'tr' ? 'Verileri Düzenle' : 'Edit Data'}
          </button>
        )}
        {state?.filePath && (
          <button
            className="exam-secondary-action"
            type="button"
            onClick={() => void remove()}
            disabled={disabled}
          >
            {text.remove}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
