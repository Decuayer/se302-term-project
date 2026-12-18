import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const RENDERER_ROOT = path.resolve(__dirname, '../../../src/renderer')

function walkTsx(dir: string): string[] {
  const entries = readdirSync(dir)
  const files: string[] = []
  for (const entry of entries) {
    const full = path.join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) {
      files.push(...walkTsx(full))
    } else if (entry.endsWith('.tsx')) {
      files.push(full)
    }
  }
  return files
}

/**
 * Words/tokens allowed verbatim in JSX text (brand name, standardized Demo Mode badge,
 * language codes, and non-localized file format tokens).
 */
const ALLOWED_JSX_TEXT = new Set([
  'Exam',
  'Scheduler',
  'Exam Scheduler',
  'DEMO DATA',
  'TR',
  'EN',
  'CSV',
  'PDF',
  'Excel',
])

/**
 * Generic UI primitives that intentionally accept localized labels as props with English
 * fallback defaults (all callers pass localized labels from messages.ts).
 */
const PRIMITIVE_FILES = new Set([
  'components/ui/Alert.tsx',
  'components/ui/Modal.tsx',
  'components/TaskPlaceholder.tsx',
  'components/LanguageSelector.tsx',
  'pages/_document.tsx',
])

const USER_FACING_ATTRS = new Set(['placeholder', 'aria-label', 'title', 'alt'])
const HAS_LETTERS_RE = /[A-Za-zÇĞİÖŞÜçğıöşü]{2,}/

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

describe('renderer no-hardcoded-strings check', () => {
  const tsxFiles = walkTsx(RENDERER_ROOT).map((full) => ({
    full,
    rel: path.relative(RENDERER_ROOT, full).replace(/\\/g, '/'),
  }))

  it('has no local copyByLang dictionaries or inline language === "tr" UI ternaries', () => {
    const violations: string[] = []
    for (const { full, rel } of tsxFiles) {
      if (PRIMITIVE_FILES.has(rel)) continue
      const source = stripComments(readFileSync(full, 'utf8'))
      if (/\bcopyByLang\b/.test(source)) {
        violations.push(`${rel}: defines or references local copyByLang`)
      }
      if (/language\s*===\s*['"](?:tr|en)['"]\s*\?\s*['"`]/.test(source)) {
        violations.push(`${rel}: contains inline language === 'tr'/'en' string ternary`)
      }
    }
    expect(violations).toEqual([])
  })

  it('has no hardcoded user-facing JSX text or placeholder/aria-label/title/alt literals', () => {
    const violations: string[] = []

    for (const { full, rel } of tsxFiles) {
      if (PRIMITIVE_FILES.has(rel)) continue
      const content = readFileSync(full, 'utf8')
      const sf = ts.createSourceFile(full, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

      const visit = (node: ts.Node) => {
        if (ts.isJsxText(node)) {
          const text = node.getText(sf).trim()
          if (text && HAS_LETTERS_RE.test(text) && !ALLOWED_JSX_TEXT.has(text)) {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
            violations.push(`${rel}:${line + 1} hardcoded JSX text "${text}"`)
          }
        } else if (ts.isJsxAttribute(node)) {
          const name = node.name.getText(sf)
          if (
            USER_FACING_ATTRS.has(name) &&
            node.initializer &&
            ts.isStringLiteral(node.initializer)
          ) {
            const value = node.initializer.text.trim()
            if (HAS_LETTERS_RE.test(value) && !ALLOWED_JSX_TEXT.has(value)) {
              const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
              violations.push(`${rel}:${line + 1} hardcoded ${name}="${value}"`)
            }
          }
        }
        ts.forEachChild(node, visit)
      }

      visit(sf)
    }

    expect(violations).toEqual([])
  })
})
