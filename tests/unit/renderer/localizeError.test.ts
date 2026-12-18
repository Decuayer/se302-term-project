import { describe, expect, it } from 'vitest'
import {
  ALL_IMPORT_ISSUE_CODES,
  ALL_IPC_ERROR_CODES,
  IPC_ERROR_MESSAGES,
  localizeBackendMessage,
  localizeImportIssue,
  localizeIpcError,
  localizeIpcErrorStructured,
  localizeRuleLabel,
  stripInternalCodes,
} from '../../../src/renderer/lib/localizeError'

describe('localizeError [#22]', () => {
  it('defines non-empty Turkish and English messages for all 11 IpcErrorCode values', () => {
    expect(ALL_IPC_ERROR_CODES).toHaveLength(11)
    for (const code of ALL_IPC_ERROR_CODES) {
      expect(IPC_ERROR_MESSAGES.en[code].trim().length).toBeGreaterThan(0)
      expect(IPC_ERROR_MESSAGES.tr[code].trim().length).toBeGreaterThan(0)
    }
  })

  it('formats all 25 ImportIssueCode values in both EN and TR with parameters', () => {
    expect(ALL_IMPORT_ISSUE_CODES).toHaveLength(25)
    const sampleParams = {
      extension: '.xlsx',
      category: 'classrooms',
      actual: 'courses',
      expected: 'students',
      value: 'bad-row',
      classroomId: 'Classroom_01',
      previousLine: 3,
      courseId: 'CourseCode_01',
      studentId: 'Std_ID_001',
      count: 2,
      sample: 'A, B',
      total: 120,
    }
    for (const code of ALL_IMPORT_ISSUE_CODES) {
      const en = localizeImportIssue(
        {
          fileName: 'sample.csv',
          lineNumber: 4,
          severity: 'error',
          code,
          params: sampleParams,
          message: 'English raw diagnostic',
        },
        'en',
      )
      const tr = localizeImportIssue(
        {
          fileName: 'sample.csv',
          lineNumber: 4,
          severity: 'error',
          code,
          params: sampleParams,
          message: 'English raw diagnostic',
        },
        'tr',
      )
      expect(en.summary.trim().length, `Empty EN summary for ${code}`).toBeGreaterThan(0)
      expect(tr.summary.trim().length, `Empty TR summary for ${code}`).toBeGreaterThan(0)
      expect(tr.technicalDetails).toBe('sample.csv:4 · English raw diagnostic')
    }
  })

  it('translates known parser, progress, and scheduler messages into Turkish', () => {
    expect(localizeBackendMessage('Schedule generated.', 'tr')).toBe('Sınav çizelgesi oluşturuldu.')
    expect(
      localizeBackendMessage(
        'Capacity of Classroom_01 must be a positive integer, found "forty".',
        'tr',
      ),
    ).toBe(
      '"Classroom_01" dersliğinin kapasitesi pozitif bir tam sayı olmalıdır (bulunan: "forty").',
    )
    expect(
      localizeBackendMessage(
        'Unsupported file type ".xlsx". Choose the students file as .csv or .txt.',
        'tr',
      ),
    ).toContain('Desteklenmeyen dosya türü ".xlsx"')
    expect(localizeBackendMessage('The file is empty.', 'tr')).toBe('Dosya boş.')
  })

  it('separates localized summary from raw English technical details in structured IPC errors', () => {
    const raw = 'Unexpected low-level detail'
    const tr = localizeIpcErrorStructured('TIMEOUT', raw, 'tr')
    expect(tr.summary).toBe(IPC_ERROR_MESSAGES.tr.TIMEOUT)
    expect(tr.technicalDetails).toBe(raw)

    const enWithCode = localizeIpcErrorStructured(
      'NOT_IMPLEMENTED',
      'Not yet wired (task D2-4).',
      'en',
    )
    expect(enWithCode.summary).toBe('Not yet wired.')
    expect(enWithCode.technicalDetails).toBe('Not yet wired (task D2-4).')
  })

  it('keeps English messages verbatim and appends raw unknown detail in legacy localizeIpcError', () => {
    const raw = 'Unexpected low-level detail'
    expect(localizeBackendMessage(raw, 'en')).toBe(raw)
    expect(localizeIpcError('TIMEOUT', raw, 'tr')).toContain(IPC_ERROR_MESSAGES.tr.TIMEOUT)
    expect(localizeIpcError('TIMEOUT', raw, 'tr')).toContain(raw)
  })

  it('translates rule codes and strips internal reference codes from UI strings', () => {
    expect(localizeRuleLabel('SR-03/SR-05', 'en')).toBe(
      'Classroom capacity · No overlapping classroom exams',
    )
    expect(localizeRuleLabel('SR-02', 'tr')).toBe('Ardışık oturum yasağı')
    expect(stripInternalCodes('Invalid period (D-04) for solver (task D3-6).')).toBe(
      'Invalid period for solver.',
    )
  })
})
