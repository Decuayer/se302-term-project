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
import { Card, CardHeader, PageLayout } from '../components/ui'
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
      <PageLayout title={text.help} description={text.helpSubtitle}>
        <Card as="nav" aria-label={tocLabel[language]} data-testid="help-toc">
          <CardHeader title={tocLabel[language]} />
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {USER_GUIDE_SECTIONS.map(({ id, copy }, index) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="exam-text-link"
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
        </Card>

        <Card padding="none" className="exam-guide overflow-hidden">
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
                  <span>{section.title}</span>
                  <span className="exam-guide-chevron" aria-hidden="true" />
                </summary>
                <div className="exam-guide-body grid gap-3">
                  <p>{section.body}</p>
                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="list-disc space-y-1.5 ps-5 text-sm text-[var(--color-ink-secondary)]">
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
                          className="rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3.5 text-sm"
                        >
                          <dt className="font-semibold text-[var(--color-primary-900)]">
                            {faq.question}
                          </dt>
                          <dd className="mt-1 text-[var(--color-ink-secondary)]">{faq.answer}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </details>
            )
          })}
        </Card>
      </PageLayout>
    </>
  )
}
