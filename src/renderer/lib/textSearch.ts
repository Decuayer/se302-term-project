/**
 * @file textSearch.ts
 * @module renderer/lib
 *
 * Responsibility: Locale-safe case-insensitive substring matching for both Turkish
 * (İ/i, I/ı, Ş/ş, Ğ/ğ, Ü/ü, Ö/ö, Ç/ç) and English/ASCII identifiers (e.g. Std_ID_001).
 *
 * JavaScript's default `String.prototype.toLowerCase()` maps Turkish capital `İ` (U+0130)
 * to two code units (`i` + U+0307 combining dot above), so `"İZMİRLİ".toLowerCase()` fails
 * to match `"İzmirli".toLowerCase()` after the first character, and `"ŞİMŞEK"` fails to match
 * `"Şimşek"`. Conversely, using only `toLocaleLowerCase('tr-TR')` would fold ASCII `I` in
 * `"Std_ID_001"` to dotless `ı`, breaking `"std_id"` queries. Checking NFC-normalized Turkish
 * folding alongside combining-dot-stripped default folding handles both without false positives
 * between `ı` and `i`.
 */

/** Returns true when `text` contains `query` (case-insensitive, Turkish- and ASCII-safe). */
export function matchesSearch(text: string, query: string): boolean {
  const trimmed = query.trim()
  if (!trimmed) return true

  const normText = text.normalize('NFC')
  const normQuery = trimmed.normalize('NFC')

  if (normText.toLocaleLowerCase('tr-TR').includes(normQuery.toLocaleLowerCase('tr-TR'))) {
    return true
  }

  const foldedText = normText.toLowerCase().replace(/\u0307/g, '')
  const foldedQuery = normQuery.toLowerCase().replace(/\u0307/g, '')
  return foldedText.includes(foldedQuery)
}
