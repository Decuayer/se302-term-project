/**
 * @file help.tsx
 * @module renderer/pages
 *
 * Responsibility: Offline, illustrated user guide reachable from the Help menu (F1)
 * and the sidebar. Features a sticky Table of Contents, 10 structured sections,
 * tabular references, styled CSV code blocks, localized WebP screenshots,
 * plain-language glossary with muted spec references, troubleshooting table, and FAQ.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-6 (#21)
 * References: SRS FR-14, NFR-05, Sec. 6 step 6
 */
import Head from 'next/head'
import { useState } from 'react'
import { useLanguage } from '../components/LanguageProvider'
import { useOnboarding } from '../components/Onboarding/ProductTour'
import { Badge, Button, Card, CardHeader, PageLayout } from '../components/ui'
import { USER_GUIDE_SECTIONS } from '../content/userGuide'

export default function HelpPage() {
  const { language, text } = useLanguage()
  const { startTour } = useOnboarding()
  const ui = text.helpPage
  const [activeId, setActiveId] = useState<string>(USER_GUIDE_SECTIONS[0].id)

  const jumpToSection = (id: string) => {
    setActiveId(id)
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <>
      <Head>
        <title>{`${text.help} - Exam Scheduler`}</title>
      </Head>
      <PageLayout
        title={text.help}
        description={text.helpSubtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success" dot>
              {ui.offlineBadge}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              data-testid="replay-tour-button"
              onClick={startTour}
            >
              {ui.replayTour}
            </Button>
          </div>
        }
      >
        <div className="grid w-full min-w-0 items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Sticky side-navigation Table of Contents */}
          <Card
            as="nav"
            aria-label={ui.toc}
            data-testid="help-toc"
            data-tour="help-toc"
            className="lg:sticky lg:top-6"
          >
            <CardHeader title={ui.toc} />
            <ol className="grid gap-1">
              {USER_GUIDE_SECTIONS.map(({ id, copy }, index) => {
                const isActive = activeId === id
                return (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      aria-current={isActive ? 'location' : undefined}
                      onClick={(event) => {
                        event.preventDefault()
                        jumpToSection(id)
                      }}
                      className={[
                        'block rounded-[var(--radius-control)] px-2.5 py-2 text-sm transition-colors wrap-break-word',
                        isActive
                          ? 'bg-[var(--color-primary-50)] font-semibold text-[var(--color-primary-900)]'
                          : 'text-[var(--color-ink-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-primary-900)]',
                      ].join(' ')}
                    >
                      {index + 1}. {copy[language].title}
                    </a>
                  </li>
                )
              })}
            </ol>
          </Card>

          {/* Guide Sections */}
          <div className="grid w-full min-w-0 gap-5">
            {USER_GUIDE_SECTIONS.map(({ id, copy }, index) => {
              const section = copy[language]
              return (
                <Card
                  key={id}
                  id={id}
                  aria-labelledby={`help-section-${id}`}
                  className="scroll-mt-6"
                >
                  <CardHeader
                    title={
                      <span className="inline-flex items-baseline gap-2">
                        <span className="text-xs font-bold text-[var(--color-accent-700)] tabular-nums">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span>{section.title}</span>
                      </span>
                    }
                    headingId={`help-section-${id}`}
                  />

                  <p className="type-body max-w-[76ch] text-[var(--color-ink-secondary)]">
                    {section.body}
                  </p>

                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="max-w-[76ch] list-disc space-y-2 ps-5 text-sm text-[var(--color-ink-secondary)]">
                      {section.bullets.map((bullet, idx) => (
                        <li key={idx}>{bullet}</li>
                      ))}
                    </ul>
                  )}

                  {section.tables &&
                    section.tables.map((table, tableIdx) => (
                      <div
                        key={tableIdx}
                        className="w-full overflow-x-auto rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)]"
                      >
                        <table className="w-full min-w-[34rem] border-collapse text-sm">
                          {table.caption && (
                            <caption className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-3.5 py-2 text-left text-xs font-semibold text-[var(--color-ink-muted)]">
                              {table.caption}
                            </caption>
                          )}
                          <thead className="bg-[var(--color-primary-50)] text-[var(--color-primary-900)]">
                            <tr>
                              {table.headers.map((header, hIdx) => (
                                <th
                                  key={hIdx}
                                  scope="col"
                                  className="border-b border-[var(--color-border-subtle)] px-3.5 py-2.5 text-left text-xs font-semibold"
                                >
                                  {header}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {table.rows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className="border-b border-[var(--color-border-subtle)] last:border-b-0 odd:bg-[var(--color-surface-card)] even:bg-[var(--color-surface-subtle)]/60"
                              >
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className={[
                                      'px-3.5 py-2.5 align-top text-xs leading-relaxed',
                                      cIdx === 0
                                        ? 'font-semibold text-[var(--color-primary-900)]'
                                        : 'text-[var(--color-ink-secondary)]',
                                    ].join(' ')}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}

                  {section.examples && section.examples.length > 0 && (
                    <div className="grid gap-3 md:grid-cols-2">
                      {section.examples.map((example, exIdx) => (
                        <div
                          key={exIdx}
                          className="grid content-start gap-2 rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[var(--color-primary-900)]">
                              {example.title}
                            </h3>
                            <span className="rounded-[var(--radius-control)] bg-[var(--color-surface-card)] px-2 py-0.5 font-mono text-xs text-[var(--color-ink-muted)]">
                              {example.filename}
                            </span>
                          </div>
                          <pre className="overflow-x-auto rounded-[var(--radius-control)] bg-[var(--color-primary-950)] p-3 font-mono text-xs leading-relaxed text-[var(--exam-on-primary)]">
                            <code>{example.code}</code>
                          </pre>
                          {example.note && (
                            <p className="type-caption text-[var(--color-ink-secondary)]">
                              {example.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {section.glossary && section.glossary.length > 0 && (
                    <dl className="grid gap-3 sm:grid-cols-2">
                      {section.glossary.map((item, gIdx) => (
                        <div
                          key={gIdx}
                          className="grid content-start gap-1.5 rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-3.5"
                        >
                          <dt className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold text-[var(--color-primary-900)]">
                            <span>{item.term}</span>
                            {item.referenceCode && (
                              <span className="font-mono text-[11px] font-normal text-[var(--color-ink-muted)]">
                                ({ui.referenceLabel}: {item.referenceCode})
                              </span>
                            )}
                          </dt>
                          <dd className="text-xs leading-relaxed text-[var(--color-ink-secondary)]">
                            {item.description}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {section.faqs && section.faqs.length > 0 && (
                    <dl className="grid gap-3">
                      {section.faqs.map((faq, fIdx) => (
                        <div
                          key={fIdx}
                          className="rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-4 text-sm"
                        >
                          <dt className="font-semibold text-[var(--color-primary-900)]">
                            {faq.question}
                          </dt>
                          <dd className="mt-1.5 text-[var(--color-ink-secondary)] leading-relaxed">
                            {faq.answer}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {section.screenshots && section.screenshots.length > 0 && (
                    <div
                      className={
                        section.screenshots.length > 1 ? 'grid gap-4 md:grid-cols-2' : 'grid gap-4'
                      }
                    >
                      {section.screenshots.map((shot) => (
                        <figure
                          key={shot.slug}
                          className="overflow-hidden rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)]"
                        >
                          <img
                            src={`/guide/${language}/${shot.slug}.webp`}
                            alt={shot.alt}
                            loading="lazy"
                            className="block h-auto w-full border-b border-[var(--color-border-subtle)]"
                          />
                          <figcaption className="type-caption px-3.5 py-2.5 text-[var(--color-ink-secondary)]">
                            {shot.caption}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                </Card>
              )
            })}
          </div>
        </div>
      </PageLayout>
    </>
  )
}
