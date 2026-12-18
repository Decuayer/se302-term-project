/**
 * @file ExportMenuButton.tsx
 * @module renderer/components
 *
 * Responsibility: Reusable export dropdown button allowing the user to export any
 * schedule scope (full package, courses, single course, classrooms, single classroom,
 * students, single student, daily matrix, or proctor rosters) as Excel, CSV, or PDF.
 */
import { useEffect, useRef, useState } from 'react'
import type { ExportFormat, ExportScope } from '../../shared/ipcTypes'
import { useDemo } from '../demo/DemoProvider'
import { useAppStore } from '../store/useAppStore'
import { useLanguage } from './LanguageProvider'
import { Badge, Button } from './ui'

const copyByLang = {
  en: {
    export: 'Export',
    exporting: 'Exporting…',
    xlsx: 'Excel Workbook (.xlsx)',
    csv: 'CSV File(s) (.csv)',
    pdf: 'PDF Document (.pdf)',
    demoHint: 'Switch to Real Mode with a generated schedule to export files.',
    defaultTag: 'Default',
  },
  tr: {
    export: 'Dışa Aktar',
    exporting: 'Aktarılıyor…',
    xlsx: 'Excel Çalışma Kitabı (.xlsx)',
    csv: 'CSV Dosyası (.csv)',
    pdf: 'PDF Belgesi (.pdf)',
    demoHint: 'Dosya dışa aktarmak için gerçek modda oluşturulmuş bir çizelge gerekir.',
    defaultTag: 'Varsayılan',
  },
}

export interface ExportMenuButtonProps {
  scope: ExportScope
  targetId?: string
  dayIndex?: number
  label?: string
  variant?: 'primary' | 'secondary'
}

export function ExportMenuButton({
  scope,
  targetId,
  dayIndex,
  label,
  variant = 'secondary',
}: ExportMenuButtonProps) {
  const { language } = useLanguage()
  const copy = copyByLang[language]
  const { demo } = useDemo()
  const exporting = useAppStore((state) => state.exporting)
  const defaultFormat = useAppStore((state) => state.settings.export.defaultFormat)
  const exportDetailed = useAppStore((state) => state.exportDetailed)
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const orderedFormats: readonly ExportFormat[] = [
    defaultFormat,
    ...(['xlsx', 'csv', 'pdf'] as const).filter((f) => f !== defaultFormat),
  ]

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const disabled = exporting || demo !== null

  function trigger(format: ExportFormat) {
    setOpen(false)
    void exportDetailed({ format, scope, targetId, dayIndex, language })
  }

  return (
    <div className="relative inline-block print:hidden" ref={containerRef}>
      <Button
        variant={variant}
        size="md"
        loading={exporting}
        disabled={disabled}
        title={demo ? copy.demoHint : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{exporting ? copy.exporting : (label ?? copy.export)}</span>
        <span aria-hidden="true" className="text-xs">
          ▾
        </span>
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1.5 min-w-60 rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-1.5 shadow-[var(--shadow-elevated)]"
        >
          {orderedFormats.map((format) => (
            <button
              key={format}
              type="button"
              role="menuitem"
              className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] px-3 py-2 text-left text-sm font-medium text-[var(--color-ink-primary)] transition-colors hover:bg-[var(--color-primary-50)] hover:text-[var(--color-primary-900)]"
              onClick={() => trigger(format)}
            >
              <span>{copy[format]}</span>
              {format === defaultFormat && <Badge variant="neutral">{copy.defaultTag}</Badge>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
