/**
 * Prints the CHANGELOG.md section of one version; used by .github/workflows/release.yml.
 * Usage: node scripts/releaseNotes.mjs 0.2.0-rc.1
 * Owner: Demir Cücü - D1-6
 */
import { readFileSync } from 'node:fs'

const version = process.argv[2]
const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
const section = changelog.split(/^(?=## )/m).find((part) => part.startsWith(`## [${version}]`))
const notes = section?.split('\n').slice(1).join('\n').trim()
if (!notes) {
  console.error(`CHANGELOG.md has no section "## [${version}]" with release notes.`)
  process.exit(1)
}
console.log(notes)
