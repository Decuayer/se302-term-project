import { useRef, useState } from 'react'
import type { ImportFileState } from '../../shared/ipcTypes'
import { localizeImportIssue } from '../lib/localizeError'
import { useAppStore } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'
import { Alert, Badge, Button } from './ui'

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
  const [dragging, setDragging] = useState(false)
  const accepted = state?.status === 'accepted'
  const disabled = demoActions ? demoActions.busy : ipcBusy

  async function perform(action: () => Promise<void>, failure: string) {
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? `${failure} ${err.message}` : failure)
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

  const fileName = state?.filePath ? state.filePath.split(/[/\\]/).at(-1) : null
  const hasErrors = state?.issues.some((issue) => issue.severity === 'error') ?? false

  return (
    <div
      className={[
        'exam-file-card transition-colors',
        dragging ? 'border-[var(--color-accent-500)] bg-[var(--color-accent-50)]' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-category={category}
      onDragOver={(event) => {
        if (!demoActions && event.dataTransfer.types.includes('Files')) {
          event.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        setDragging(false)
        if (demoActions || !event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        if (event.dataTransfer.files.length === 1) select(event.dataTransfer.files[0])
        else if (!disabled) setError(text.chooseOneFile)
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        {showHeading && <h2 className="type-card-title">{text[category]}</h2>}
        <Badge status={state?.status} dot role="status">
          {demoActions?.statusLabel ?? (state ? text.status[state.status] : text.statusUnavailable)}
          {accepted && ` · ${numbers.format(state.recordCount)} ${text.records}`}
        </Badge>
      </div>

      {(error || hasErrors) && (
        <p className="type-small text-[var(--color-ink-muted)]">{text.formatHints[category]}</p>
      )}

      {fileName && (
        <p
          className="type-caption truncate rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] px-2.5 py-1.5 font-mono text-[var(--color-ink-secondary)]"
          title={fileName}
        >
          {fileName}
        </p>
      )}

      {state && state.issues.length > 0 && (
        <Alert
          variant={hasErrors ? 'error' : 'warning'}
          technicalDetailsLabel={text.common.technicalDetails}
          technicalDetails={
            state.issues
              .map((issue) => localizeImportIssue(issue, language).technicalDetails)
              .filter(Boolean)
              .join('\n') || undefined
          }
          className="shadow-none"
        >
          <ul className="exam-file-issues list-disc ps-4">
            {state.issues.map((issue, index) => (
              <li
                key={index}
                className="text-xs leading-relaxed text-[var(--color-ink-primary)]"
                data-severity={issue.severity}
              >
                <span className="font-mono font-semibold">
                  {issue.fileName}
                  {issue.lineNumber !== null && `:${issue.lineNumber}`}
                </span>
                {' · '}
                {localizeImportIssue(issue, language).summary}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="exam-file-actions pt-1">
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
        <Button
          variant="secondary"
          size="md"
          aria-describedby={availabilityId}
          disabled={disabled}
          onClick={demoActions?.choose ?? (() => fileInput.current?.click())}
        >
          {state?.filePath ? text.replace : text.choose}
        </Button>
        {accepted && onEditData && !demoActions && (
          <Button variant="ghost" size="md" onClick={onEditData} disabled={disabled}>
            {text.importActions.editData}
          </Button>
        )}
        {state?.filePath && (
          <Button variant="danger" size="md" onClick={() => void remove()} disabled={disabled}>
            {text.remove}
          </Button>
        )}
      </div>

      {error && <Alert variant="error" message={error} className="shadow-none" />}
    </div>
  )
}
