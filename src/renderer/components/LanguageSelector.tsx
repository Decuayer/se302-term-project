import { useId } from 'react'
import { setLanguage, useLanguage } from './LanguageProvider'

const options = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'en', label: 'English' },
] as const

export function LanguageSelector() {
  const { language, text } = useLanguage()
  const groupName = useId()

  return (
    <fieldset className="exam-language">
      <legend className="sr-only">{text.language}</legend>
      {options.map(({ id, label }) => (
        <label key={id}>
          <input
            className="sr-only"
            type="radio"
            name={groupName}
            value={id}
            aria-label={label}
            checked={language === id}
            onChange={() => setLanguage(id)}
          />
          <span lang={id}>{id.toUpperCase()}</span>
        </label>
      ))}
    </fieldset>
  )
}
