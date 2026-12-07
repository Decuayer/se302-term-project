/**
 * @file _app.tsx
 * @module renderer/pages
 *
 * Responsibility: Next.js application root; applies global styles and the shared
 * application layout to every page.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-1
 */
import type { AppProps } from 'next/app'
import { LanguageProvider } from '../components/LanguageProvider'
import { AppLayout } from '../components/Layout/AppLayout'
import { SetupSession } from '../components/Onboarding/SetupSession'
import { DemoProvider } from '../demo/DemoProvider'

import '../styles/globals.css'
import '../styles/sidebar-icons.css'

export default function ExamSchedulerApp({ Component, pageProps }: AppProps) {
  return (
    <LanguageProvider>
      <SetupSession>
        <DemoProvider>
          <AppLayout>
            <Component {...pageProps} />
          </AppLayout>
        </DemoProvider>
      </SetupSession>
    </LanguageProvider>
  )
}
