import { useRef, useState, type ReactNode } from 'react'
import { useLanguage } from './LanguageProvider'
import { ExportMenuButton } from './ExportMenuButton'
import { Button, Card, FormField, Input } from './ui'

export function ScheduleLookup({
  scope,
  query,
  change,
  choose,
  clear,
  showAll,
  visible,
  matches: results,
  children,
}: {
  scope: 'students' | 'courses'
  query: string
  change: (value: string) => void
  choose: (id: string) => void
  clear: () => void
  showAll: () => void
  visible: boolean
  matches: string[]
  children?: ReactNode
}) {
  const { text } = useLanguage()
  const student = scope === 'students'
  const id = student ? 'student-search' : 'course-search'
  const label = student ? text.studentView.search : text.courseView.code
  const [active, setActive] = useState(-1)
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  // Prioritize a complete identifier even when it also occurs inside many longer IDs.
  const exact = results.indexOf(query.trim())
  const matches =
    exact > 0
      ? [results[exact], ...results.slice(0, 6).filter((id) => id !== results[exact])].slice(0, 6)
      : results.slice(0, 6)
  const expanded = open && matches.length > 0
  function select(value: string) {
    choose(value)
    setOpen(false)
    setActive(-1)
  }
  function reset() {
    clear()
    setActive(-1)
    input.current?.focus()
  }
  return (
    <Card
      aria-label={label}
      data-tour={student ? 'student-view' : 'course-view'}
      className="print:hidden"
    >
      <div
        className="flex flex-wrap items-end gap-3"
        onKeyDown={(e) => {
          if (e.key === 'Escape') reset()
        }}
      >
        <FormField label={label} htmlFor={id} className="min-w-48 flex-[2]">
          <div className="relative">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="M15 15l6 6" />
            </svg>
            <Input
              ref={input}
              id={id}
              data-filter={student ? undefined : 'query'}
              autoComplete="off"
              style={{ paddingInline: '40px' }}
              role="combobox"
              aria-autocomplete="list"
              aria-controls={expanded ? id + '-options' : undefined}
              aria-expanded={expanded}
              aria-activedescendant={expanded && matches[active] ? id + active : undefined}
              value={query}
              onFocus={() => setOpen(true)}
              onBlur={() => {
                setOpen(false)
                setActive(-1)
              }}
              onChange={(e) => {
                change(e.target.value)
                setActive(-1)
                setOpen(true)
              }}
              onKeyDown={(e) => {
                if (!matches.length) return
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  setOpen(true)
                  setActive(
                    e.key === 'ArrowDown'
                      ? (active + 1) % matches.length
                      : active <= 0
                        ? matches.length - 1
                        : active - 1,
                  )
                }
                if (e.key === 'Enter') select(matches[active] ?? matches[0])
              }}
            />
            {expanded && (
              <ul
                role="listbox"
                id={id + '-options'}
                className="absolute z-20 mt-1 w-full rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
              >
                {matches.map((item, i) => (
                  <li
                    key={item}
                    id={id + i}
                    role="option"
                    aria-selected={active === i}
                    className="cursor-pointer rounded-lg px-3 py-2 text-sm hover:bg-slate-100 aria-selected:bg-orange-100"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => select(item)}
                  >
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </FormField>
        {children}
        <Button variant="primary" onClick={showAll}>
          {text.lookup[scope]}
        </Button>
        <ExportMenuButton
          scope={scope}
          label={student ? text.studentView.exportAllStudents : text.courseView.exportAllCourses}
        />
        {(visible || query) && (
          <Button aria-label={text.calendar.clear} title={text.common.close} onClick={reset}>
            <span className="text-lg leading-none" aria-hidden="true">
              ×
            </span>
          </Button>
        )}
      </div>
    </Card>
  )
}
