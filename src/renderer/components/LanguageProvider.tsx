import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { messages, type Language } from '../content/messages'

const storageKey = 'exam-studio.language'
const changeEvent = 'exam-studio:language'
let memoryLanguage: Language | undefined

function readLanguage(): Language {
  if (memoryLanguage) return memoryLanguage

  try {
    return window.localStorage.getItem(storageKey) === 'en' ? 'en' : 'tr'
  } catch {
    return 'tr'
  }
}

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) {
      memoryLanguage = undefined
      callback()
    }
  }

  window.addEventListener('storage', onStorage)
  window.addEventListener(changeEvent, callback)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(changeEvent, callback)
  }
}

function setLanguage(language: Language) {
  memoryLanguage = language
  try {
    window.localStorage.setItem(storageKey, language)
  } catch {
    // Keep the selection for this session when storage is unavailable.
  }
  window.dispatchEvent(new Event(changeEvent))
}

const languageTools = {
  tr: { language: 'tr', text: messages.tr, numbers: new Intl.NumberFormat('tr') },
  en: { language: 'en', text: messages.en, numbers: new Intl.NumberFormat('en') },
} as const
const LanguageContext = createContext<(typeof languageTools)[Language]>(languageTools.tr)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const language = useSyncExternalStore<Language>(subscribe, readLanguage, () => 'tr')

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  return (
    <LanguageContext.Provider value={languageTools[language]}>{children}</LanguageContext.Provider>
  )
}

export function useLanguage() {
  return useContext(LanguageContext)
}

export { setLanguage }
