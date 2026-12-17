import { describe, expect, it } from 'vitest'
import {
  ALL_IPC_ERROR_CODES,
  IPC_ERROR_MESSAGES,
  localizeBackendMessage,
  localizeIpcError,
} from '../../../src/renderer/lib/localizeError'

describe('localizeError [#22]', () => {
  it('defines non-empty Turkish and English messages for all 11 IpcErrorCode values', () => {
    expect(ALL_IPC_ERROR_CODES).toHaveLength(11)
    for (const code of ALL_IPC_ERROR_CODES) {
      expect(IPC_ERROR_MESSAGES.en[code].trim().length).toBeGreaterThan(0)
      expect(IPC_ERROR_MESSAGES.tr[code].trim().length).toBeGreaterThan(0)
    }
  })

  it('translates known parser, progress, and scheduler messages into Turkish', () => {
    expect(localizeBackendMessage('Schedule generated.', 'tr')).toBe('Sınav çizelgesi oluşturuldu.')
    expect(
      localizeBackendMessage(
        'Capacity of Classroom_01 must be a positive integer, found "forty".',
        'tr',
      ),
    ).toBe('"Classroom_01" sınıfının kapasitesi pozitif bir tam sayı olmalıdır (bulunan: "forty").')
    expect(
      localizeBackendMessage(
        'Unsupported file type ".xlsx". Choose the students file as .csv or .txt.',
        'tr',
      ),
    ).toContain('Desteklenmeyen dosya türü ".xlsx"')
    expect(localizeBackendMessage('The file is empty.', 'tr')).toBe('Dosya boş.')
  })

  it('keeps English messages verbatim and appends raw unknown detail in Turkish', () => {
    const raw = 'Unexpected low-level detail'
    expect(localizeBackendMessage(raw, 'en')).toBe(raw)
    expect(localizeIpcError('TIMEOUT', raw, 'tr')).toContain(IPC_ERROR_MESSAGES.tr.TIMEOUT)
    expect(localizeIpcError('TIMEOUT', raw, 'tr')).toContain(raw)
  })
})
