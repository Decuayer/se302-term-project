/**
 * @file help.tsx
 * @module renderer/pages
 *
 * Responsibility: Built-in user guide, available offline and reachable from the Help
 * menu and the sidebar.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-6
 * References: SRS FR-14, NFR-05, Sec. 6 step 6
 */
import Head from 'next/head'
import { useLanguage } from '../components/LanguageProvider'
import { PageHeader } from '../components/PageHeader'
import { USER_GUIDE_SECTIONS } from '../content/userGuide'

export default function HelpPage() {
  const { language, text } = useLanguage()

  return (
    <>
      <Head>
        <title>{`${text.help} - Exam Scheduler`}</title>
      </Head>
      <PageHeader title={text.help} subtitle={text.helpSubtitle} />
      <div className="exam-guide exam-glass">
        {USER_GUIDE_SECTIONS.map(({ id, copy }, index) => (
          <details key={id} id={id} open={index === 0}>
            <summary>
              {copy[language].title}
              <span className="exam-guide-chevron" aria-hidden="true" />
            </summary>
            <p>{copy[language].body}</p>
          </details>
        ))}
      </div>
    </>
  )
}
