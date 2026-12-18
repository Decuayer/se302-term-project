import { describe, expect, it } from 'vitest'
import { messages } from '../../../src/renderer/content/messages'
import { USER_GUIDE_SECTIONS } from '../../../src/renderer/content/userGuide'
import { demoMessages } from '../../../src/renderer/demo/messages'

const INTERNAL_CODE_RE = /\b(?:D[1-6]-\d+|T-0|D-\d{2}|FR-\d{2}|NFR-\d{2}|SR-\d{2})\b/

function collectKeyShapes(value: unknown, prefix = ''): Map<string, string> {
  const result = new Map<string, string>()
  if (Array.isArray(value)) {
    result.set(prefix, `array(${value.length})`)
    value.forEach((item, index) => {
      for (const [k, v] of collectKeyShapes(item, `${prefix}[${index}]`)) {
        result.set(k, v)
      }
    })
    return result
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const next = prefix ? `${prefix}.${key}` : key
      if (child !== null && typeof child === 'object') {
        for (const [k, v] of collectKeyShapes(child, next)) {
          result.set(k, v)
        }
      } else {
        result.set(next, typeof child)
      }
    }
    return result
  }
  result.set(prefix, typeof value)
  return result
}

function collectStrings(value: unknown, prefix = ''): Array<{ path: string; text: string }> {
  const out: Array<{ path: string; text: string }> = []
  if (typeof value === 'string') {
    out.push({ path: prefix, text: value })
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => out.push(...collectStrings(item, `${prefix}[${index}]`)))
  } else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      out.push(...collectStrings(child, prefix ? `${prefix}.${key}` : key))
    }
  }
  return out
}

describe('TR/EN i18n key parity', () => {
  it('keeps identical keys, value types, and array lengths across messages.en and messages.tr', () => {
    const enKeys = collectKeyShapes(messages.en)
    const trKeys = collectKeyShapes(messages.tr)

    const missingInTr = [...enKeys.keys()].filter((k) => !trKeys.has(k))
    const missingInEn = [...trKeys.keys()].filter((k) => !enKeys.has(k))
    expect(missingInTr, 'Keys present in EN but missing in TR').toEqual([])
    expect(missingInEn, 'Keys present in TR but missing in EN').toEqual([])

    for (const [key, enType] of enKeys) {
      expect(trKeys.get(key), `Type mismatch at messages.${key}`).toBe(enType)
    }
  })

  it('keeps identical keys and types across demoMessages.en and demoMessages.tr', () => {
    const enKeys = collectKeyShapes(demoMessages.en)
    const trKeys = collectKeyShapes(demoMessages.tr)
    expect([...enKeys.keys()].sort()).toEqual([...trKeys.keys()].sort())
    for (const [key, enType] of enKeys) {
      expect(trKeys.get(key), `Type mismatch at demoMessages.${key}`).toBe(enType)
    }
  })

  it('keeps every user-facing message non-empty and free of internal project codes', () => {
    for (const [lang, dict] of [
      ['messages.en', messages.en],
      ['messages.tr', messages.tr],
      ['demoMessages.en', demoMessages.en],
      ['demoMessages.tr', demoMessages.tr],
    ] as const) {
      for (const { path, text } of collectStrings(dict, lang)) {
        expect(text.trim().length, `Empty string at ${path}`).toBeGreaterThan(0)
        expect(text, `Internal code leaked into UI string at ${path}`).not.toMatch(INTERNAL_CODE_RE)
      }
    }
  })

  it('keeps identical section, bullet, table, example, screenshot, glossary, and FAQ counts in EN and TR user guide', () => {
    expect(USER_GUIDE_SECTIONS.length).toBeGreaterThanOrEqual(10)
    for (const section of USER_GUIDE_SECTIONS) {
      const en = section.copy.en
      const tr = section.copy.tr
      expect(en.title.trim().length, `Empty EN title in ${section.id}`).toBeGreaterThan(0)
      expect(tr.title.trim().length, `Empty TR title in ${section.id}`).toBeGreaterThan(0)
      expect(en.body.trim().length, `Empty EN body in ${section.id}`).toBeGreaterThan(0)
      expect(tr.body.trim().length, `Empty TR body in ${section.id}`).toBeGreaterThan(0)
      expect(en.bullets?.length ?? 0, `Bullets mismatch in ${section.id}`).toBe(
        tr.bullets?.length ?? 0,
      )
      expect(en.tables?.length ?? 0, `Tables mismatch in ${section.id}`).toBe(
        tr.tables?.length ?? 0,
      )
      expect(en.examples?.length ?? 0, `Examples mismatch in ${section.id}`).toBe(
        tr.examples?.length ?? 0,
      )
      expect(en.screenshots?.length ?? 0, `Screenshots mismatch in ${section.id}`).toBe(
        tr.screenshots?.length ?? 0,
      )
      expect(en.glossary?.length ?? 0, `Glossary mismatch in ${section.id}`).toBe(
        tr.glossary?.length ?? 0,
      )
      expect(en.faqs?.length ?? 0, `FAQs mismatch in ${section.id}`).toBe(tr.faqs?.length ?? 0)
    }
  })
})
