/**
 * @file localizeError.ts
 * @module renderer/lib
 *
 * Responsibility: Maps IPC error codes and common English backend/parser/progress
 * messages to localized Turkish & English user-facing strings (#22, NFR-03, NFR-04).
 * English mode returns backend details verbatim so diagnostics stay exact.
 */
import type { IpcErrorCode } from '../../shared/ipcTypes'
import type { Language } from '../content/messages'

export const ALL_IPC_ERROR_CODES: readonly IpcErrorCode[] = [
  'INVALID_INPUT',
  'FORBIDDEN',
  'NOT_READY',
  'BUSY',
  'NOT_IMPLEMENTED',
  'IMPORT_FAILED',
  'ENGINE_ERROR',
  'CANCELLED',
  'TIMEOUT',
  'WORKER_CRASHED',
  'INTERNAL_ERROR',
]

export const IPC_ERROR_MESSAGES: Record<Language, Record<IpcErrorCode, string>> = {
  en: {
    INVALID_INPUT: 'Invalid request parameters. Check your inputs and try again.',
    FORBIDDEN: 'Access denied for this request.',
    NOT_READY: 'Required input files are not ready yet.',
    BUSY: 'A scheduling run is already in progress. Wait for it to finish or cancel it.',
    NOT_IMPLEMENTED: 'This feature is not available yet.',
    IMPORT_FAILED: 'The selected file could not be imported.',
    ENGINE_ERROR: 'The scheduling engine encountered an error.',
    CANCELLED: 'Scheduling was cancelled.',
    TIMEOUT: 'Scheduling exceeded the time limit and was stopped.',
    WORKER_CRASHED: 'The background scheduling process stopped unexpectedly.',
    INTERNAL_ERROR: 'An unexpected application error occurred.',
  },
  tr: {
    INVALID_INPUT: 'Geçersiz istek parametreleri. Girdilerinizi kontrol edip tekrar deneyin.',
    FORBIDDEN: 'Bu işlem için erişim reddedildi.',
    NOT_READY: 'Gerekli veri dosyaları henüz hazır değil.',
    BUSY: 'Zaten devam eden bir sınav planlama işlemi var. Bitmesini bekleyin veya iptal edin.',
    NOT_IMPLEMENTED: 'Bu özellik henüz kullanılabilir değil.',
    IMPORT_FAILED: 'Seçilen dosya içe aktarılamadı.',
    ENGINE_ERROR: 'Sınav planlama motoru bir hatayla karşılaştı.',
    CANCELLED: 'Sınav planlama iptal edildi.',
    TIMEOUT: 'Sınav planlama zaman aşımı süresini aştığı için durduruldu.',
    WORKER_CRASHED: 'Arka plan planlama işlemi beklenmedik şekilde sonlandı.',
    INTERNAL_ERROR: 'Beklenmedik bir uygulama hatası oluştu.',
  },
}

const TR_PATTERNS: readonly [RegExp, (...args: string[]) => string][] = [
  [/^Schedule generated\.$/i, () => 'Sınav çizelgesi oluşturuldu.'],
  [
    /^No valid schedule could be generated\.?$/i,
    () => 'Zorunlu kuralları sağlayan geçerli bir çizelge oluşturulamadı.',
  ],
  [/^Preparing the input data…$/i, () => 'Girdi verileri hazırlanıyor…'],
  [
    /^Searching: (\d+) of (\d+) exams placed \((\d+) days × (\d+) slots\)…$/i,
    (_m, placed, total, days, slots) =>
      `Aranıyor: ${placed} / ${total} sınav yerleştirildi (${days} gün × ${slots} oturum)…`,
  ],
  [
    /^No valid schedule found; trying (\d+) days × (\d+) slots…$/i,
    (_m, days, slots) => `Geçerli çizelge bulunamadı; ${days} gün × ${slots} oturum deneniyor…`,
  ],
  [/^Scheduling was cancelled\.$/i, () => 'Sınav planlama iptal edildi.'],
  [
    /^Import all four input files before generating the schedule\.$/i,
    () => 'Çizelge oluşturmadan önce dört veri dosyasının tamamını içe aktarın.',
  ],
  [
    /^A schedule is already being generated\..*$/i,
    () => 'Zaten bir sınav çizelgesi oluşturuluyor. Bitmesini bekleyin veya iptal edin.',
  ],
  [
    /^Unsupported file type "([^"]+)"\. Choose the (\w+) file as \.csv or \.txt\.$/i,
    (_m, ext) => `Desteklenmeyen dosya türü "${ext}". Lütfen .csv veya .txt dosyası seçin.`,
  ],
  [/^The file is empty\.$/i, () => 'Dosya boş.'],
  [/^The file contains no student IDs\.$/i, () => 'Dosyada öğrenci numarası bulunamadı.'],
  [/^The file contains no course codes\.$/i, () => 'Dosyada ders kodu bulunamadı.'],
  [/^The file contains no classrooms\.$/i, () => 'Dosyada sınıf kaydı bulunamadı.'],
  [/^The file contains no attendance lists\.$/i, () => 'Dosyada devam listesi bulunamadı.'],
  [
    /^This looks like the (\w+) file, not the (\w+) file\. Choose the correct file for this card\.$/i,
    (_m, actual, expected) =>
      `Bu dosya "${expected}" yerine "${actual}" dosyasına benziyor. Bu kart için doğru dosyayı seçin.`,
  ],
  [
    /^Capacity of (.+) must be a positive integer, found "([^"]*)"\.$/i,
    (_m, room, found) =>
      `"${room}" sınıfının kapasitesi pozitif bir tam sayı olmalıdır (bulunan: "${found}").`,
  ],
  [
    /^(\d+) student ID\(s\) in the attendance lists are not in the students file: (.+)\.$/i,
    (_m, count, list) =>
      `Devam listelerindeki ${count} öğrenci numarası öğrenci dosyasında bulunamadı: ${list}.`,
  ],
  [
    /^(\d+) course code\(s\) in the attendance lists are not in the courses file: (.+)\.$/i,
    (_m, count, list) =>
      `Devam listelerindeki ${count} ders kodu ders dosyasında bulunamadı: ${list}.`,
  ],
  [/^Exported: (.+)$/i, (_m, filePath) => `Dışa aktarıldı: ${filePath}`],
]

/**
 * Localizes a backend/parser/progress text message.
 * In English, returns the backend message verbatim. In Turkish, translates known
 * messages and otherwise preserves the detail so no diagnostic information is lost.
 */
export function localizeBackendMessage(message: string, language: Language): string {
  const trimmed = message.trim()
  if (!trimmed || language === 'en') return message
  for (const [pattern, format] of TR_PATTERNS) {
    const match = pattern.exec(trimmed)
    if (match) return format(...match)
  }
  return message
}

/**
 * Localizes an IPC error by code and optional backend detail message (#22).
 */
export function localizeIpcError(
  code: IpcErrorCode,
  detail: string | undefined,
  language: Language,
): string {
  const localizedDetail = detail ? localizeBackendMessage(detail, language) : ''
  if (language === 'en') {
    return localizedDetail || IPC_ERROR_MESSAGES.en[code]
  }
  const base = IPC_ERROR_MESSAGES.tr[code]
  if (!localizedDetail || localizedDetail === base) return base
  // If the detail was translated into Turkish (differs from original), show it directly.
  if (detail && localizedDetail !== detail.trim()) return localizedDetail
  return `${base} (${localizedDetail})`
}

const RULE_LABELS: Record<Language, Record<string, string>> = {
  en: {
    'SR-01': 'Daily exam limit (max 2 per day)',
    'SR-02': 'No consecutive exam slots',
    'SR-03': 'Classroom capacity',
    'SR-04': 'No overlapping student exams',
    'SR-05': 'No overlapping classroom exams',
    'SR-06': 'Balanced exam days',
    'SR-07': 'Balanced classroom usage',
    'SR-08': 'Valid schedule guarantee',
  },
  tr: {
    'SR-01': 'Günlük sınav sınırı (en fazla 2 sınav)',
    'SR-02': 'Ardışık oturum yasağı',
    'SR-03': 'Derslik kapasitesi',
    'SR-04': 'Öğrenci çakışma yasağı',
    'SR-05': 'Derslik çakışma yasağı',
    'SR-06': 'Dengeli sınav günleri',
    'SR-07': 'Dengeli derslik kullanımı',
    'SR-08': 'Geçerli çizelge güvencesi',
  },
}

/**
 * Translates internal rule codes (e.g. "SR-03" or "SR-03/SR-05") to plain user-facing wording.
 */
export function localizeRuleLabel(rule: string, language: Language): string {
  const labels = RULE_LABELS[language]
  return rule
    .split('/')
    .map((part) => labels[part.trim()] ?? part.trim())
    .join(' · ')
}

/**
 * Removes parenthesized internal reference codes (e.g. "(SR-02)", "(D-04)", "(task D3-4)")
 * from backend diagnostic strings before displaying them in the UI.
 */
export function stripInternalCodes(text: string): string {
  return text
    .replace(/\s*\((?:task\s+)?(?:D[1-6]-\d+|T-0|D-\d{2}|FR-\d+|NFR-\d+|SR-\d{2})\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
