/**
 * @file help.tsx
 * @module renderer/pages
 *
 * Responsibility: Built-in user guide, available offline and reachable from the Help
 * menu and the sidebar, with an interactive table of contents, file-format details,
 * and FAQ.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-6 (#21)
 * References: SRS FR-14, NFR-05, Sec. 6 step 6
 */
import Head from 'next/head'
import { useState } from 'react'
import { useLanguage } from '../components/LanguageProvider'
import { PageHeader } from '../components/PageHeader'
import { USER_GUIDE_SECTIONS } from '../content/userGuide'

const tocLabel = {
  en: 'Table of Contents',
  tr: 'İçindekiler',
}

export default function HelpPage() {
  const { language, text } = useLanguage()
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set([USER_GUIDE_SECTIONS[0].id]))

  const jumpToSection = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <>
      <Head>
        <title>{`${text.help} - Exam Scheduler`}</title>
      </Head>
      <PageHeader title={text.help} subtitle={text.helpSubtitle} />

      <nav
        aria-label={tocLabel[language]}
        className="exam-panel exam-glass mb-4"
        data-testid="help-toc"
      >
        <h2 className="text-base font-semibold text-[var(--exam-navy)]">{tocLabel[language]}</h2>
        <ol className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {USER_GUIDE_SECTIONS.map(({ id, copy }, index) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="exam-text-link text-sm"
                onClick={(event) => {
                  event.preventDefault()
                  jumpToSection(id)
                }}
              >
                {index + 1}. {copy[language].title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="exam-guide exam-glass">
        {USER_GUIDE_SECTIONS.map(({ id, copy }) => {
          const section = copy[language]
          const isOpen = openIds.has(id)
          return (
            <details
              key={id}
              id={id}
              open={isOpen}
              onToggle={(event) => {
                const nowOpen = event.currentTarget.open
                setOpenIds((prev) => {
                  if (prev.has(id) === nowOpen) return prev
                  const next = new Set(prev)
                  if (nowOpen) next.add(id)
                  else next.delete(id)
                  return next
                })
              }}
            >
              <summary>
                {section.title}
                <span className="exam-guide-chevron" aria-hidden="true" />
              </summary>
              <div className="grid gap-3 pb-2">
                <p>{section.body}</p>
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="list-disc space-y-1.5 ps-5 text-sm text-slate-700">
                    {section.bullets.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                )}
                {section.faqs && section.faqs.length > 0 && (
                  <dl className="grid gap-3 pt-1">
                    {section.faqs.map((faq, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-white/80 p-3 text-sm"
                      >
                        <dt className="font-semibold text-[var(--exam-navy)]">{faq.question}</dt>
                        <dd className="mt-1 text-slate-700">{faq.answer}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </details>
          )
        })}
      </div>
    </>
  )
}
