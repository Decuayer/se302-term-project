import { useState } from 'react'
import type { ImportFileState } from '../../shared/ipcTypes'
import { useAppStore } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'

interface FileStatusCardProps {
  category: ImportFileState['category']
  state?: ImportFileState
  availabilityId: string
  showHeading?: boolean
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
  demoActions,
}: FileStatusCardProps) {
  const { text, numbers } = useLanguage()
  const removeFile = useAppStore((store) => store.removeFile)
  const [removing, setRemoving] = useState(false)
  const [removeFailed, setRemoveFailed] = useState(false)
  const accepted = state?.status === 'accepted'

  async function remove() {
    if (demoActions) {
      demoActions.remove()
      return
    }

    setRemoving(true)
    setRemoveFailed(false)
    try {
      await removeFile(category)
    } catch {
      setRemoveFailed(true)
    } finally {
      setRemoving(false)
    }
  }

  return (
    <div className="exam-file-card" data-category={category}>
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
              {issue.lineNumber !== null && `:${issue.lineNumber}`} · {issue.message}
            </li>
          ))}
        </ul>
      )}
      <div className="exam-file-actions">
        {/* The bridge currently accepts absolute paths but cannot extract one from a DOM File. */}
        <button
          type="button"
          className="exam-secondary-action"
          aria-describedby={availabilityId}
          disabled={!demoActions || demoActions.busy}
          onClick={demoActions?.choose}
        >
          {state?.filePath ? text.replace : text.choose}
        </button>
        {state?.filePath && (
          <button
            className="exam-secondary-action"
            type="button"
            onClick={() => void remove()}
            disabled={removing || demoActions?.busy}
          >
            {text.remove}
          </button>
        )}
      </div>
      {removeFailed && <p role="alert">{text.removeFailed}</p>}
    </div>
  )
}
