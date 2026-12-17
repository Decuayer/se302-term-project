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

const copyByLang = {
  en: {
    export: 'Export',
    exporting: 'Exporting…',
    xlsx: 'Excel Workbook (.xlsx)',
    csv: 'CSV File(s) (.csv)',
    pdf: 'PDF Document (.pdf)',
    demoHint: 'Switch to Real Mode with a generated schedule to export files.',
  },
  tr: {
    export: 'Dışa Aktar',
    exporting: 'Aktarılıyor…',
    xlsx: 'Excel Çalışma Kitabı (.xlsx)',
    csv: 'CSV Dosyası (.csv)',
    pdf: 'PDF Belgesi (.pdf)',
    demoHint: 'Dosya dışa aktarmak için gerçek modda oluşturulmuş bir çizelge gerekir.',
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
  const exportDetailed = useAppStore((state) => state.exportDetailed)
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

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
      <button
        type="button"
        className={variant === 'primary' ? 'exam-primary-action' : 'exam-secondary-action'}
        disabled={disabled}
        title={demo ? copy.demoHint : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{exporting ? copy.exporting : (label ?? copy.export)}</span>
        <span aria-hidden="true" className="ms-1.5 text-xs">
          ▾
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1.5 min-w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
        >
          {(['xlsx', 'csv', 'pdf'] as const).map((format) => (
            <button
              key={format}
              type="button"
              role="menuitem"
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-800 hover:bg-brand-50 hover:text-[var(--exam-navy)]"
              onClick={() => trigger(format)}
            >
              <span>{copy[format]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
