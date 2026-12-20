/**
 * @file localizeError.ts
 * @module renderer/lib
 *
 * Responsibility: Maps every IpcErrorCode, ImportIssueCode, scheduling rule code,
 * and backend/progress message to localized Turkish & English user-facing strings (#22, NFR-03, NFR-04).
 * Raw English backend diagnostics are separated into optional `technicalDetails` so they
 * appear only inside the Alert's collapsible Technical details disclosure.
 */
import type {
  ImportIssueCode,
  ImportIssueDto,
  InputCategory,
  IpcErrorCode,
} from '../../shared/ipcTypes'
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

export const ALL_IMPORT_ISSUE_CODES: readonly ImportIssueCode[] = [
  'UNSUPPORTED_FILE_TYPE',
  'NOT_A_FILE',
  'FILE_NOT_FOUND',
  'FILE_EMPTY',
  'NOT_UTF8',
  'FILE_READ_FAILED',
  'CATEGORY_MISMATCH',
  'NO_RECORDS',
  'INVALID_ID_ROW',
  'INVALID_CLASSROOM_ROW',
  'INVALID_CAPACITY',
  'DUPLICATE_ENTRY',
  'HEADING_GUESSED',
  'ATTENDANCE_MISSING_COURSE',
  'ATTENDANCE_INVALID_COURSE',
  'ATTENDANCE_NO_STUDENT_LIST',
  'ATTENDANCE_UNCLOSED_LIST',
  'ATTENDANCE_UNREADABLE_ENTRY',
  'ATTENDANCE_DUPLICATE_STUDENT',
  'ATTENDANCE_DUPLICATE_COURSE',
  'UNKNOWN_COURSES_IN_ATTENDANCE',
  'UNKNOWN_STUDENTS_IN_ATTENDANCE',
  'EMPTY_COURSES_WARNING',
  'CAPACITY_EXCEEDED_WARNING',
  'UNEXPECTED_PARSE_ERROR',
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

const CATEGORY_LABELS: Record<Language, Record<InputCategory, string>> = {
  en: {
    students: 'students',
    courses: 'courses',
    classrooms: 'classrooms',
    attendance: 'attendance lists',
  },
  tr: {
    students: 'öğrenciler',
    courses: 'dersler',
    classrooms: 'derslikler',
    attendance: 'devam listeleri',
  },
}

function catLabel(value: string | number | undefined, language: Language): string {
  const key = String(value ?? '') as InputCategory
  return CATEGORY_LABELS[language][key] ?? String(value ?? '')
}

type IssueParams = Record<string, string | number>

const IMPORT_ISSUE_FORMATTERS: Record<
  Language,
  Record<ImportIssueCode, (p: IssueParams) => string>
> = {
  en: {
    UNSUPPORTED_FILE_TYPE: (p) =>
      `Unsupported file type "${p.extension ?? ''}". Choose the ${catLabel(p.category, 'en')} file as .csv or .txt.`,
    NOT_A_FILE: () => 'The selected path is not a regular file.',
    FILE_NOT_FOUND: () => 'The file cannot be found or opened.',
    FILE_EMPTY: () => 'The file is empty.',
    NOT_UTF8: () => 'The file is not valid UTF-8 text. Save it as UTF-8 and try again.',
    FILE_READ_FAILED: () => 'The file could not be read from disk.',
    CATEGORY_MISMATCH: (p) =>
      `This looks like the ${catLabel(p.actual, 'en')} file, not the ${catLabel(p.expected, 'en')} file. Choose the correct file for this card.`,
    NO_RECORDS: (p) => `The file contains no ${catLabel(p.category, 'en')} records.`,
    INVALID_ID_ROW: (p) =>
      `Expected a single identifier without spaces or punctuation, found "${p.value ?? ''}".`,
    INVALID_CLASSROOM_ROW: (p) => `Expected "classroomId;capacity", found "${p.value ?? ''}".`,
    INVALID_CAPACITY: (p) =>
      `Capacity of ${p.classroomId ?? ''} must be a positive integer, found "${p.value ?? ''}".`,
    DUPLICATE_ENTRY: (p) =>
      `Duplicate entry "${p.value ?? ''}" (first seen on line ${p.previousLine ?? ''}); ignored.`,
    HEADING_GUESSED: (p) =>
      `"${p.value ?? ''}" was read as a heading and skipped. If it is a data row, add a heading line above it.`,
    ATTENDANCE_MISSING_COURSE: () => 'Student list without a course code line; ignored.',
    ATTENDANCE_INVALID_COURSE: (p) => `Expected a course code, found "${p.value ?? ''}"; ignored.`,
    ATTENDANCE_NO_STUDENT_LIST: (p) => `Course ${p.courseId ?? ''} has no student list; ignored.`,
    ATTENDANCE_UNCLOSED_LIST: (p) => `Student list of ${p.courseId ?? ''} is not closed with "]".`,
    ATTENDANCE_UNREADABLE_ENTRY: (p) =>
      `Unreadable entry "${p.value ?? ''}" in the list of ${p.courseId ?? ''}; ignored.`,
    ATTENDANCE_DUPLICATE_STUDENT: (p) =>
      `Student ${p.studentId ?? ''} appears twice in the list of ${p.courseId ?? ''}; ignored.`,
    ATTENDANCE_DUPLICATE_COURSE: (p) =>
      `Duplicate course "${p.courseId ?? ''}" (first seen on line ${p.previousLine ?? ''}); ignored.`,
    UNKNOWN_COURSES_IN_ATTENDANCE: (p) =>
      `${p.count ?? 0} course code(s) in the attendance lists are not in the courses file: ${p.sample ?? ''}.`,
    UNKNOWN_STUDENTS_IN_ATTENDANCE: (p) =>
      `${p.count ?? 0} student ID(s) in the attendance lists are not in the students file: ${p.sample ?? ''}.`,
    EMPTY_COURSES_WARNING: (p) =>
      `${p.count ?? 0} course(s) have no registered students and need no exam: ${p.sample ?? ''}.`,
    CAPACITY_EXCEEDED_WARNING: (p) =>
      `${p.courseId ?? ''} has ${p.count ?? 0} students, but all classrooms together seat only ${p.total ?? 0}.`,
    UNEXPECTED_PARSE_ERROR: () =>
      'The file could not be read. Check that it is a valid input file.',
  },
  tr: {
    UNSUPPORTED_FILE_TYPE: (p) =>
      `Desteklenmeyen dosya türü "${p.extension ?? ''}". ${catLabel(p.category, 'tr')} dosyasını .csv veya .txt olarak seçin.`,
    NOT_A_FILE: () => 'Seçilen yol geçerli bir dosya değil.',
    FILE_NOT_FOUND: () => 'Dosya bulunamadı veya açılamadı.',
    FILE_EMPTY: () => 'Dosya boş.',
    NOT_UTF8: () =>
      'Dosya geçerli UTF-8 metin biçiminde değil. UTF-8 olarak kaydedip tekrar deneyin.',
    FILE_READ_FAILED: () => 'Dosya diskten okunamadı.',
    CATEGORY_MISMATCH: (p) =>
      `Bu dosya "${catLabel(p.expected, 'tr')}" yerine "${catLabel(p.actual, 'tr')}" dosyasına benziyor. Bu kart için doğru dosyayı seçin.`,
    NO_RECORDS: (p) => `Dosyada ${catLabel(p.category, 'tr')} kaydı bulunamadı.`,
    INVALID_ID_ROW: (p) =>
      `Boşluk veya noktalama içermeyen tek bir kod bekleniyordu, bulunan: "${p.value ?? ''}".`,
    INVALID_CLASSROOM_ROW: (p) =>
      `"derslikKodu;kapasite" biçimi bekleniyordu, bulunan: "${p.value ?? ''}".`,
    INVALID_CAPACITY: (p) =>
      `"${p.classroomId ?? ''}" dersliğinin kapasitesi pozitif bir tam sayı olmalıdır (bulunan: "${p.value ?? ''}").`,
    DUPLICATE_ENTRY: (p) =>
      `Yinelenen kayıt "${p.value ?? ''}" (ilk olarak ${p.previousLine ?? ''}. satırda görüldü); yoksayıldı.`,
    HEADING_GUESSED: (p) =>
      `"${p.value ?? ''}" başlık satırı olarak okunup atlandı. Eğer bir veri satırıysa üzerine bir başlık satırı ekleyin.`,
    ATTENDANCE_MISSING_COURSE: () => 'Ders kodu satırı olmayan öğrenci listesi; yoksayıldı.',
    ATTENDANCE_INVALID_COURSE: (p) =>
      `Ders kodu bekleniyordu, bulunan: "${p.value ?? ''}"; yoksayıldı.`,
    ATTENDANCE_NO_STUDENT_LIST: (p) =>
      `${p.courseId ?? ''} dersinin öğrenci listesi yok; yoksayıldı.`,
    ATTENDANCE_UNCLOSED_LIST: (p) =>
      `${p.courseId ?? ''} dersinin öğrenci listesi "]" ile kapatılmamış.`,
    ATTENDANCE_UNREADABLE_ENTRY: (p) =>
      `${p.courseId ?? ''} listesinde okunamayan kayıt "${p.value ?? ''}"; yoksayıldı.`,
    ATTENDANCE_DUPLICATE_STUDENT: (p) =>
      `${p.studentId ?? ''} öğrencisi ${p.courseId ?? ''} listesinde birden fazla kez geçiyor; yoksayıldı.`,
    ATTENDANCE_DUPLICATE_COURSE: (p) =>
      `Yinelenen ders "${p.courseId ?? ''}" (ilk olarak ${p.previousLine ?? ''}. satırda görüldü); yoksayıldı.`,
    UNKNOWN_COURSES_IN_ATTENDANCE: (p) =>
      `Devam listelerindeki ${p.count ?? 0} ders kodu dersler dosyasında bulunamadı: ${p.sample ?? ''}.`,
    UNKNOWN_STUDENTS_IN_ATTENDANCE: (p) =>
      `Devam listelerindeki ${p.count ?? 0} öğrenci numarası öğrenciler dosyasında bulunamadı: ${p.sample ?? ''}.`,
    EMPTY_COURSES_WARNING: (p) =>
      `${p.count ?? 0} derste kayıtlı öğrenci yok ve sınav gerekmiyor: ${p.sample ?? ''}.`,
    CAPACITY_EXCEEDED_WARNING: (p) =>
      `${p.courseId ?? ''} dersinde ${p.count ?? 0} öğrenci var ancak tüm dersliklerin toplam kapasitesi ${p.total ?? 0}.`,
    UNEXPECTED_PARSE_ERROR: () =>
      'Dosya okunamadı. Geçerli bir girdi dosyası olduğundan emin olun.',
  },
}

const TR_PATTERNS: readonly [RegExp, (...args: string[]) => string][] = [
  [/^Schedule generated\.$/i, () => 'Sınav çizelgesi oluşturuldu.'],
  [
    /^No valid schedule could be generated\.?$/i,
    () => 'Zorunlu kuralları sağlayan geçerli bir çizelge oluşturulamadı.',
  ],
  [/^Preparing the input data…$/i, () => 'Girdi verileri hazırlanıyor…'],
  [/^Starting the scheduler…$/i, () => 'Planlayıcı başlatılıyor…'],
  [/^Searching for a valid schedule…$/i, () => 'Geçerli sınav çizelgesi aranıyor…'],
  [/^Scheduler finished\.$/i, () => 'Planlayıcı tamamlandı.'],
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
    /^The scheduler did not finish within (\d+) seconds? and was stopped\.$/i,
    (_m, seconds) => `Sınav planlama ${seconds} saniye içinde tamamlanamadı ve durduruldu.`,
  ],
  [
    /^Not enough classroom slots are available in (\d+) days? × (\d+) slots? to schedule all (\d+) course\(s\) without classroom conflicts or capacity violations\.$/i,
    (_m, days, slots, count) =>
      `${days} gün × ${slots} oturum döneminde ${count} dersin tamamını derslik çakışması veya kapasite aşımı olmadan yerleştirecek yeterli derslik oturumu bulunmuyor.`,
  ],
  [
    /^Part of (\d+) courses taken by the same student, which cannot fit in (\d+) days? × (\d+) slots? under the max-two-per-day \(SR-01\) and no-consecutive-slot \(SR-02\) rules\.$/i,
    (_m, count, days, slots) =>
      `Aynı öğrencinin aldığı ${count} derslik grubun parçası; günde en fazla 2 sınav ve ardışık oturum yasağı kurallarıyla ${days} gün × ${slots} oturum dönemine sığmıyor.`,
  ],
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
  [/^The file contains no classrooms\.$/i, () => 'Dosyada derslik kaydı bulunamadı.'],
  [/^The file contains no attendance lists\.$/i, () => 'Dosyada devam listesi bulunamadı.'],
  [/^The file contains no course lists\.$/i, () => 'Dosyada ders devam listesi bulunamadı.'],
  [
    /^This looks like the (.+) file, not the (.+) file\. Choose the correct file for this card\.$/i,
    (_m, actual, expected) =>
      `Bu dosya "${expected}" yerine "${actual}" dosyasına benziyor. Bu kart için doğru dosyayı seçin.`,
  ],
  [
    /^Capacity of (.+) must be a positive integer, found "([^"]*)"\.$/i,
    (_m, room, found) =>
      `"${room}" dersliğinin kapasitesi pozitif bir tam sayı olmalıdır (bulunan: "${found}").`,
  ],
  [
    /^(\d+) student ID\(s\) in the attendance lists are not in the students file: (.+)\.$/i,
    (_m, count, list) =>
      `Devam listelerindeki ${count} öğrenci numarası öğrenciler dosyasında bulunamadı: ${list}.`,
  ],
  [
    /^(\d+) course code\(s\) in the attendance lists are not in the courses file: (.+)\.$/i,
    (_m, count, list) =>
      `Devam listelerindeki ${count} ders kodu dersler dosyasında bulunamadı: ${list}.`,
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

export interface LocalizedErrorView {
  summary: string
  technicalDetails?: string
}

/**
 * Maps an ImportIssueDto (using its stable `code` and `params` when available, or fallback
 * text matching) to a localized user-facing summary plus optional raw English technical detail.
 */
export function localizeImportIssue(issue: ImportIssueDto, language: Language): LocalizedErrorView {
  const location =
    issue.lineNumber !== null ? `${issue.fileName}:${issue.lineNumber}` : issue.fileName
  if (issue.code && IMPORT_ISSUE_FORMATTERS[language][issue.code]) {
    const summary = IMPORT_ISSUE_FORMATTERS[language][issue.code](issue.params ?? {})
    const rawDetail = issue.message.trim()
    const showTech =
      rawDetail.length > 0 &&
      rawDetail !== summary &&
      (language === 'tr' || issue.code === 'FILE_READ_FAILED')
    return {
      summary,
      ...(showTech ? { technicalDetails: `${location} · ${rawDetail}` } : {}),
    }
  }
  const translated = localizeBackendMessage(issue.message, language)
  const rawDetail = issue.message.trim()
  const showTech = language === 'tr' && rawDetail.length > 0 && translated === issue.message
  return {
    summary: translated,
    ...(showTech ? { technicalDetails: `${location} · ${rawDetail}` } : {}),
  }
}

/**
 * Maps an IPC error code and optional English backend detail into a localized user-facing
 * summary plus optional `technicalDetails` for collapsible Alert disclosures (#22).
 */
export function localizeIpcErrorStructured(
  code: IpcErrorCode,
  detail: string | undefined,
  language: Language,
): LocalizedErrorView {
  const base = IPC_ERROR_MESSAGES[language][code]
  const raw = detail?.trim() ?? ''
  if (!raw) return { summary: base }

  const localizedDetail = stripInternalCodes(localizeBackendMessage(raw, language))
  if (language === 'en') {
    const clean = stripInternalCodes(raw)
    if (clean === base || !clean) return { summary: base }
    return { summary: clean, technicalDetails: raw !== clean ? raw : undefined }
  }

  if (localizedDetail !== raw && localizedDetail !== base) {
    return { summary: localizedDetail, technicalDetails: raw }
  }
  return { summary: base, technicalDetails: raw }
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
