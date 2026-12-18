/**
 * @file settings.tsx
 * @module renderer/pages
 *
 * Responsibility: Algorithm & System Settings screen. Lets Student Affairs configure
 * the lexicographic priority order of soft scheduling rules, algorithm heuristics,
 * exam period & slot labels, relaxation bounds, institutional report branding, and
 * export preferences, with persistence across sessions and one-click reset to T-0 defaults.
 */
import Head from 'next/head'
import { useState } from 'react'
import type {
  AppSettingsDto,
  CourseOrderingStrategyDto,
  ExportFormat,
  RankingCriterionDto,
  RelaxationStepDto,
  RoomStrategyDto,
  SlotPreferenceDto,
} from '../../shared/ipcTypes'
import {
  ALGORITHM_PRESETS,
  cloneAppSettings,
  SETTINGS_LIMITS,
  type AlgorithmPresetId,
} from '../../core/config/settings'
import { setLanguage, useLanguage } from '../components/LanguageProvider'
import { PageLayout } from '../components/ui'
import { useAppStore } from '../store/useAppStore'

const copyByLang = {
  en: {
    tabs: {
      algorithm: 'Algorithm & Priorities',
      period: 'Exam Period & Relaxation',
      system: 'System & Export',
    },
    unsaved: 'Unsaved changes',
    savedBadge: 'All changes saved',
    save: 'Save Settings',
    saving: 'Saving…',
    reset: 'Reset to Defaults',
    savedToast: 'Settings saved. They will apply on the next scheduling run and export.',
    resetToast: 'Settings restored to defaults.',
    presetsHeading: 'Quick Algorithm Presets',
    presetsHint: 'Apply a curated priority profile or customize every rule individually below.',
    presets: {
      balanced: {
        title: 'Balanced (Default)',
        desc: 'Smallest fitting room first, even exam load across days, then balanced room load.',
      },
      minimizeRooms: {
        title: 'Minimize Classrooms',
        desc: 'Reuse already-active classrooms to reduce proctor staffing and open rooms.',
      },
      dayBalanceFirst: {
        title: 'Day Balance First',
        desc: 'Prioritize spreading exams equally across days and schedule largest courses first.',
      },
      chronologicalFirst: {
        title: 'Chronological Packing',
        desc: 'Fill earlier exam days and slots first while still keeping room fit optimal.',
      },
    },
    lexHeading: 'Priority Order',
    lexHint:
      'Criteria are evaluated strictly from Priority #1 down to #5 when ranking valid placements. Mandatory scheduling rules are always satisfied first.',
    priorityRank: (rank: number) => `Priority #${rank}`,
    moveUp: 'Move up',
    moveDown: 'Move down',
    criteria: {
      roomFit: {
        title: 'Room Capacity Fit',
        desc: 'Prefer the smallest single classroom that seats the course (or fewest rooms when split), keeping large halls free for crowded courses.',
      },
      dayBalance: {
        title: 'Balanced Exam Days',
        desc: 'Prefer days with fewer scheduled exams so the exam load is spread evenly across the period.',
      },
      chronological: {
        title: 'Chronological Order',
        desc: 'Prefer earlier (or later, based on slot preference below) days and time slots.',
      },
      roomDayBalance: {
        title: 'Daily Classroom Load',
        desc: 'Within a day, prefer the least-used classroom (or an already-used classroom in Minimize Rooms mode).',
      },
      roomPeriodBalance: {
        title: 'Period Classroom Load',
        desc: 'Across the entire exam period, balance usage across classrooms (or minimize total distinct rooms).',
      },
    },
    heuristicsHeading: 'Solver Heuristics & Weights',
    roomStrategy: 'Classroom Optimization Strategy',
    roomStrategies: {
      balanced: 'Balanced across classrooms (default)',
      minimizeRooms: 'Minimize total active classrooms (reuse used rooms)',
    },
    courseOrdering: 'Course Placement Ordering',
    courseOrderings: {
      degreeThenSize: 'Highest conflict degree, then largest course (default)',
      sizeThenDegree: 'Largest / most crowded courses first, then conflict degree',
      codeAsc: 'Alphabetical by course code (deterministic)',
    },
    slotPreference: 'Chronological Slot Preference',
    slotPreferences: {
      earliest: 'Earliest days & morning slots first',
      latest: 'Latest days & afternoon slots first',
    },
    dayBalanceWeight: 'Day Balance Weight (0 disables day-balance scoring)',
    classroomUsageWeight: 'Classroom Usage Weight (0 disables room-usage scoring)',
    allowMultiRoom: 'Allow splitting large courses across multiple classrooms in the same slot',
    periodHeading: 'Default Exam Period & Slot Time Labels',
    defaultDays: 'Default Exam Days',
    defaultSlots: 'Default Slots per Day',
    startDate: 'Exam Period Start Date (optional)',
    startDateHint:
      'Leave empty to display "Day 1, Day 2…". Set a date to include calendar dates in exports and details.',
    skipWeekends: 'Skip Saturdays & Sundays when computing calendar dates',
    slotLabelsHeading: 'Slot Time Labels',
    slotLabelPlaceholder: 'e.g. 09:00–11:00',
    addSlotLabel: 'Add Slot Label',
    removeSlot: 'Remove',
    relaxHeading: 'Automatic Period Extension',
    relaxEnabled:
      'Automatically expand exam period if no valid schedule exists in the requested period',
    relaxOrder: 'Expansion Order',
    relaxOrders: {
      slotThenDay: 'Add slots per day first, then add days (default)',
      dayThenSlot: 'Add days first, then add slots per day',
      slotOnly: 'Add slots per day only',
      dayOnly: 'Add days only',
    },
    maxSlots: 'Maximum Slots per Day',
    maxDays: 'Maximum Exam Days',
    hardRulesHeading: 'Mandatory Scheduling Rules (Always Enforced)',
    hardRules: [
      { id: '1', text: 'At most 2 exams per student on the same day.' },
      {
        id: '2',
        text: 'No consecutive exam slots on the same day for any student (at least 1 free slot between exams).',
      },
      { id: '3', text: 'Seated students in a classroom never exceed its capacity.' },
      { id: '4', text: 'No student is assigned to two exams in the same time slot.' },
      { id: '5', text: 'No classroom hosts overlapping exams in the same time slot.' },
    ],
    systemHeading: 'Application & Report Branding',
    interfaceLanguage: 'Interface Language',
    institutionName: 'Institution Name (used in PDF / Excel headers)',
    examTermTitle: 'Exam Term Title (used in PDF / Excel headers)',
    schedulerTimeout: 'Scheduler Timeout (seconds, 5–300)',
    defaultPageSize: 'Default Table Page Size',
    pageSizeAll: 'Show all rows (no pagination)',
    pageSizeRows: (n: number) => `${n} rows per page`,
    exportHeading: 'Export Preferences',
    defaultExportFormat: 'Default Export Format',
    csvDelimiter: 'CSV Column Delimiter',
    csvComma: 'Comma ( , ) — Standard RFC 4180',
    csvSemicolon: 'Semicolon ( ; ) — Turkish / European Excel',
    csvIncludeBom: 'Include UTF-8 BOM in CSV files (prevents Turkish character issues in Excel)',
    includeSignature: 'Include blank Signature column in classroom attendance rosters',
    includeRostersInFull: 'Include detailed classroom attendance rosters in Full Schedule exports',
  },
  tr: {
    tabs: {
      algorithm: 'Algoritma ve Öncelikler',
      period: 'Sınav Dönemi ve Esnetme',
      system: 'Sistem ve Dışa Aktarma',
    },
    unsaved: 'Kaydedilmemiş değişiklikler var',
    savedBadge: 'Tüm ayarlar güncel',
    save: 'Ayarları Kaydet',
    saving: 'Kaydediliyor…',
    reset: 'Varsayılanlara Sıfırla',
    savedToast:
      'Ayarlar kaydedildi. Bir sonraki planlama ve dışa aktarma işleminde geçerli olacaktır.',
    resetToast: 'Ayarlar varsayılan değerlere döndürüldü.',
    presetsHeading: 'Hızlı Algoritma Profilleri',
    presetsHint:
      'Hazır bir öncelik profili uygulayın veya aşağıdan her kriteri ayrı ayrı özelleştirin.',
    presets: {
      balanced: {
        title: 'Dengeli Dağıtım (Varsayılan)',
        desc: 'Önce en uygun küçük derslik, sonra günlere dengeli dağıtım ve dengeli derslik yükü.',
      },
      minimizeRooms: {
        title: 'Minimum Derslik Kullanımı',
        desc: 'Kullanılan derslikleri tekrar tercih ederek toplam aktif derslik ve gözetmen ihtiyacını azaltır.',
      },
      dayBalanceFirst: {
        title: 'Gün Dengesi Öncelikli',
        desc: 'Sınavları günlere eşit yaymayı en öne alır ve kalabalık dersleri ilk yerleştirir.',
      },
      chronologicalFirst: {
        title: 'Kronolojik Sıkıştırma',
        desc: 'Önce erken gün ve oturumları doldururken derslik kapasite uyumunu korur.',
      },
    },
    lexHeading: 'Öncelik Sırası',
    lexHint:
      'Geçerli yerleşimler sıralanırken kriterler kesin olarak 1. öncelikten 5. önceliğe doğru değerlendirilir. Zorunlu kurallar her zaman en önce sağlanır.',
    priorityRank: (rank: number) => `${rank}. Öncelik`,
    moveUp: 'Yukarı taşı',
    moveDown: 'Aşağı taşı',
    criteria: {
      roomFit: {
        title: 'Derslik Kapasite Uyumu',
        desc: 'Dersi tek başına alabilen en küçük dersliği (veya bölünmede en az dersliği) seçerek büyük amfileri kalabalık derslere saklar.',
      },
      dayBalance: {
        title: 'Günlük Yük Dengesi',
        desc: 'Daha az sınav bulunan günleri tercih ederek sınavları döneme eşit dağıtır.',
      },
      chronological: {
        title: 'Zaman / Oturum Sırası',
        desc: 'Aşağıdaki oturum tercihine göre daha erken (veya daha geç) gün ve oturumları öne alır.',
      },
      roomDayBalance: {
        title: 'Gün İçi Derslik Dengesi',
        desc: 'Aynı gün içinde daha az kullanılmış dersliği (veya Minimum Derslik modunda zaten kullanılan dersliği) tercih eder.',
      },
      roomPeriodBalance: {
        title: 'Dönem Geneli Derslik Dengesi',
        desc: 'Tüm sınav dönemi boyunca dersliklerin kullanımını dengeler (veya toplam derslik sayısını en aza indirir).',
      },
    },
    heuristicsHeading: 'Çözücü Sezgiselleri ve Ağırlıklar',
    roomStrategy: 'Derslik Optimizasyon Stratejisi',
    roomStrategies: {
      balanced: 'Derslikler arası dengeli dağıtım (varsayılan)',
      minimizeRooms: 'Minimum aktif derslik sayısı (kullanılan derslikleri tekrar kullan)',
    },
    courseOrdering: 'Ders Yerleştirme Sıralaması',
    courseOrderings: {
      degreeThenSize: 'En yüksek çakışma derecesi, sonra en kalabalık ders (varsayılan)',
      sizeThenDegree: 'Önce en kalabalık dersler, sonra çakışma derecesi',
      codeAsc: 'Ders koduna göre alfabetik (deterministik)',
    },
    slotPreference: 'Zaman / Oturum Yönü Tercihi',
    slotPreferences: {
      earliest: 'Önce erken günler ve sabah oturumları',
      latest: 'Önce geç günler ve öğleden sonra oturumları',
    },
    dayBalanceWeight: 'Gün Dengesi Ağırlığı (0 yapılırsa gün dengesi devre dışı kalır)',
    classroomUsageWeight:
      'Derslik Kullanım Ağırlığı (0 yapılırsa derslik dengesi devre dışı kalır)',
    allowMultiRoom:
      'Tek dersliğe sığmayan derslerin aynı oturumda birden fazla dersliğe bölünmesine izin ver',
    periodHeading: 'Varsayılan Sınav Dönemi ve Oturum Saatleri',
    defaultDays: 'Varsayılan Sınav Günü Sayısı',
    defaultSlots: 'Varsayılan Günlük Oturum Sayısı',
    startDate: 'Sınav Dönemi Başlangıç Tarihi (opsiyonel)',
    startDateHint:
      'Boş bırakılırsa "1. gün, 2. gün…" gösterilir. Tarih girilirse dışa aktarmalarda ve detaylarda takvim tarihleri de yer alır.',
    skipWeekends: 'Takvim tarihleri hesaplanırken Cumartesi ve Pazar günlerini atla',
    slotLabelsHeading: 'Oturum Saat Etiketleri',
    slotLabelPlaceholder: 'örn. 09:00–11:00',
    addSlotLabel: 'Oturum Etiketi Ekle',
    removeSlot: 'Kaldır',
    relaxHeading: 'Otomatik Dönem Genişletme Politikası',
    relaxEnabled: 'İstenen dönemde geçerli çözüm bulunamazsa sınav dönemini otomatik genişlet',
    relaxOrder: 'Genişletme Sırası',
    relaxOrders: {
      slotThenDay: 'Önce günlük oturum ekle, sonra gün ekle (varsayılan)',
      dayThenSlot: 'Önce gün ekle, sonra günlük oturum ekle',
      slotOnly: 'Sadece günlük oturum ekle',
      dayOnly: 'Sadece gün ekle',
    },
    maxSlots: 'Maksimum Günlük Oturum Sayısı',
    maxDays: 'Maksimum Sınav Günü Sayısı',
    hardRulesHeading: 'Zorunlu Sınav Planlama Kuralları (Asla Esnetilmez)',
    hardRules: [
      { id: '1', text: 'Bir öğrenci aynı gün en fazla 2 sınava girebilir.' },
      {
        id: '2',
        text: 'Bir öğrencinin aynı gün ardışık oturumlarda sınavı olamaz (en az 1 boş oturum).',
      },
      { id: '3', text: 'Bir dersliğe yerleştirilen öğrenci sayısı kapasitesini aşamaz.' },
      { id: '4', text: 'Bir öğrenci aynı oturumda birden fazla sınava atanamaz.' },
      { id: '5', text: 'Bir derslikte aynı oturumda birden fazla sınav yapılamaz.' },
    ],
    systemHeading: 'Uygulama ve Rapor Başlıkları',
    interfaceLanguage: 'Arayüz Dili',
    institutionName: 'Kurum Adı (PDF / Excel üst bilgisinde görünür)',
    examTermTitle: 'Sınav Dönemi Başlığı (PDF / Excel üst bilgisinde görünür)',
    schedulerTimeout: 'Çözücü Zaman Aşımı (saniye, 5–300)',
    defaultPageSize: 'Varsayılan Tablo Sayfalama Boyutu',
    pageSizeAll: 'Tüm satırları göster (sayfalama yok)',
    pageSizeRows: (n: number) => `Sayfa başına ${n} satır`,
    exportHeading: 'Dışa Aktarma Tercihleri',
    defaultExportFormat: 'Varsayılan Dışa Aktarma Formatı',
    csvDelimiter: 'CSV Sütun Ayırıcısı',
    csvComma: 'Virgül ( , ) — Standart RFC 4180',
    csvSemicolon: 'Noktalı Virgül ( ; ) — Türkçe / Avrupa Excel',
    csvIncludeBom: 'CSV dosyalarına UTF-8 BOM ekle (Excel’de Türkçe karakter bozulmasını önler)',
    includeSignature: 'Sınıf yoklama listelerinde boş İmza sütunu bulundur',
    includeRostersInFull: 'Tam Çizelge dışa aktarımına detaylı sınıf yoklama listelerini dahil et',
  },
}

type SettingsTab = 'algorithm' | 'period' | 'system'

function relaxOrderKey(order: RelaxationStepDto['kind'][]): string {
  if (order.length === 2 && order[0] === 'addSlotPerDay') return 'slotThenDay'
  if (order.length === 2 && order[0] === 'addDay') return 'dayThenSlot'
  if (order.length === 1 && order[0] === 'addSlotPerDay') return 'slotOnly'
  if (order.length === 1 && order[0] === 'addDay') return 'dayOnly'
  return 'slotThenDay'
}

function relaxKeyToOrder(key: string): RelaxationStepDto['kind'][] {
  switch (key) {
    case 'dayThenSlot':
      return ['addDay', 'addSlotPerDay']
    case 'slotOnly':
      return ['addSlotPerDay']
    case 'dayOnly':
      return ['addDay']
    default:
      return ['addSlotPerDay', 'addDay']
  }
}

export default function SettingsPage() {
  const { language, text } = useLanguage()
  const copy = copyByLang[language]
  const persisted = useAppStore((state) => state.settings)
  const saveSettings = useAppStore((state) => state.saveSettings)
  const resetSettings = useAppStore((state) => state.resetSettings)
  const pushToast = useAppStore((state) => state.pushToast)

  const [tab, setTab] = useState<SettingsTab>('algorithm')
  const [draftOverride, setDraftOverride] = useState<AppSettingsDto | null>(null)
  const [saving, setSaving] = useState(false)

  const draft = draftOverride ?? persisted
  const setDraft = (next: AppSettingsDto) => setDraftOverride(cloneAppSettings(next))

  const isDirty = draftOverride !== null && JSON.stringify(draft) !== JSON.stringify(persisted)

  function moveCriterion(index: number, delta: -1 | 1) {
    const nextIndex = index + delta
    if (nextIndex < 0 || nextIndex >= draft.algorithm.priorityOrder.length) return
    const nextOrder = [...draft.algorithm.priorityOrder]
    const [moved] = nextOrder.splice(index, 1)
    nextOrder.splice(nextIndex, 0, moved)
    setDraft({
      ...draft,
      algorithm: { ...draft.algorithm, priorityOrder: nextOrder },
    })
  }

  function applyPreset(presetId: AlgorithmPresetId) {
    const preset = ALGORITHM_PRESETS[presetId]
    setDraft({
      ...draft,
      algorithm: {
        ...draft.algorithm,
        priorityOrder: [...preset.priorityOrder],
        roomStrategy: preset.roomStrategy,
        courseOrdering: preset.courseOrdering,
        slotPreference: preset.slotPreference,
        scoringWeights: { ...preset.scoringWeights },
      },
    })
  }

  async function handleSave() {
    setSaving(true)
    try {
      const result = await saveSettings(draft)
      if (result.ok) {
        setDraftOverride(null)
        pushToast('success', copy.savedToast)
      } else {
        pushToast('error', result.error.message)
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleReset() {
    setSaving(true)
    try {
      const result = await resetSettings()
      if (result.ok) {
        setDraftOverride(null)
        pushToast('info', copy.resetToast)
      } else {
        pushToast('error', result.error.message)
      }
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'min-h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'

  return (
    <>
      <Head>
        <title>{`${text.settings} - Exam Scheduler`}</title>
      </Head>
      <PageLayout title={text.settings} description={text.settingsSubtitle}>
        {/* Top Navigation Tabs + Save Bar */}
        <div className="exam-panel exam-glass flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={text.settings}>
            {(['algorithm', 'period', 'system'] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`min-h-10 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  tab === key
                    ? 'bg-[var(--exam-navy)] text-white shadow-sm'
                    : 'border border-slate-300 bg-white text-[var(--exam-navy)] hover:bg-slate-50'
                }`}
              >
                {copy.tabs[key]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                isDirty ? 'bg-orange-100 text-orange-900' : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              {isDirty ? copy.unsaved : copy.savedBadge}
            </span>
            <button
              type="button"
              className="exam-secondary-action"
              disabled={saving}
              onClick={() => void handleReset()}
            >
              {copy.reset}
            </button>
            <button
              type="button"
              className="exam-primary-action"
              disabled={saving || !isDirty}
              onClick={() => void handleSave()}
            >
              {saving ? copy.saving : copy.save}
            </button>
          </div>
        </div>

        {/* TAB 1: ALGORITHM & LEXICOGRAPHIC PRIORITIES */}
        {tab === 'algorithm' && (
          <div className="grid gap-4">
            <section className="exam-panel exam-glass">
              <h2>{copy.presetsHeading}</h2>
              <p className="exam-muted">{copy.presetsHint}</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  ['balanced', 'minimizeRooms', 'dayBalanceFirst', 'chronologicalFirst'] as const
                ).map((presetId) => {
                  const preset = ALGORITHM_PRESETS[presetId]
                  const active =
                    draft.algorithm.roomStrategy === preset.roomStrategy &&
                    draft.algorithm.priorityOrder.join(',') === preset.priorityOrder.join(',')
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => applyPreset(presetId)}
                      className={`grid content-start gap-1 rounded-xl border p-3 text-start transition ${
                        active
                          ? 'border-[var(--exam-orange)] bg-orange-50/70 ring-1 ring-[var(--exam-orange)]'
                          : 'border-slate-200 bg-white hover:border-slate-400'
                      }`}
                    >
                      <span className="text-sm font-semibold text-[var(--exam-navy)]">
                        {copy.presets[presetId].title}
                      </span>
                      <span className="text-xs text-slate-600">{copy.presets[presetId].desc}</span>
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="exam-panel exam-glass" aria-labelledby="lex-priority-heading">
              <h2 id="lex-priority-heading">{copy.lexHeading}</h2>
              <p className="exam-muted">{copy.lexHint}</p>

              {/* Live Priority Formula Preview */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-2 text-xs font-semibold text-[var(--exam-navy)]">
                {draft.algorithm.priorityOrder.map((criterion, index) => (
                  <span key={criterion} className="inline-flex items-center gap-1.5">
                    <span className="rounded bg-white px-2 py-0.5 shadow-2xs">
                      {index + 1}. {copy.criteria[criterion].title}
                    </span>
                    {index < draft.algorithm.priorityOrder.length - 1 && (
                      <span aria-hidden="true" className="text-[var(--exam-orange)]">
                        →
                      </span>
                    )}
                  </span>
                ))}
              </div>

              <ol className="grid gap-2" data-testid="lexicographic-priority-list">
                {draft.algorithm.priorityOrder.map((criterion: RankingCriterionDto, index) => (
                  <li
                    key={criterion}
                    data-criterion={criterion}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--exam-navy)] text-sm font-bold text-white">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {copy.criteria[criterion].title}{' '}
                          <span className="ms-1 text-xs font-normal text-slate-500">
                            ({copy.priorityRank(index + 1)})
                          </span>
                        </p>
                        <p className="text-xs text-slate-600">{copy.criteria[criterion].desc}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--exam-navy)] hover:bg-slate-100 disabled:opacity-40"
                        disabled={index === 0}
                        aria-label={`${copy.moveUp}: ${copy.criteria[criterion].title}`}
                        onClick={() => moveCriterion(index, -1)}
                      >
                        ↑ {copy.moveUp}
                      </button>
                      <button
                        type="button"
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--exam-navy)] hover:bg-slate-100 disabled:opacity-40"
                        disabled={index === draft.algorithm.priorityOrder.length - 1}
                        aria-label={`${copy.moveDown}: ${copy.criteria[criterion].title}`}
                        onClick={() => moveCriterion(index, 1)}
                      >
                        ↓ {copy.moveDown}
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section className="exam-panel exam-glass">
              <h2>{copy.heuristicsHeading}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-1 text-sm font-medium">
                  {copy.roomStrategy}
                  <select
                    className={inputClass}
                    value={draft.algorithm.roomStrategy}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        algorithm: {
                          ...draft.algorithm,
                          roomStrategy: e.currentTarget.value as RoomStrategyDto,
                        },
                      })
                    }
                  >
                    <option value="balanced">{copy.roomStrategies.balanced}</option>
                    <option value="minimizeRooms">{copy.roomStrategies.minimizeRooms}</option>
                  </select>
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.courseOrdering}
                  <select
                    className={inputClass}
                    value={draft.algorithm.courseOrdering}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        algorithm: {
                          ...draft.algorithm,
                          courseOrdering: e.currentTarget.value as CourseOrderingStrategyDto,
                        },
                      })
                    }
                  >
                    <option value="degreeThenSize">{copy.courseOrderings.degreeThenSize}</option>
                    <option value="sizeThenDegree">{copy.courseOrderings.sizeThenDegree}</option>
                    <option value="codeAsc">{copy.courseOrderings.codeAsc}</option>
                  </select>
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.slotPreference}
                  <select
                    className={inputClass}
                    value={draft.algorithm.slotPreference}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        algorithm: {
                          ...draft.algorithm,
                          slotPreference: e.currentTarget.value as SlotPreferenceDto,
                        },
                      })
                    }
                  >
                    <option value="earliest">{copy.slotPreferences.earliest}</option>
                    <option value="latest">{copy.slotPreferences.latest}</option>
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1 text-sm font-medium">
                    {copy.dayBalanceWeight}
                    <input
                      type="number"
                      min={SETTINGS_LIMITS.minWeight}
                      max={SETTINGS_LIMITS.maxWeight}
                      step={0.5}
                      className={inputClass}
                      value={draft.algorithm.scoringWeights.dayBalance}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          algorithm: {
                            ...draft.algorithm,
                            scoringWeights: {
                              ...draft.algorithm.scoringWeights,
                              dayBalance: Number(e.currentTarget.value) || 0,
                            },
                          },
                        })
                      }
                    />
                  </label>

                  <label className="grid gap-1 text-sm font-medium">
                    {copy.classroomUsageWeight}
                    <input
                      type="number"
                      min={SETTINGS_LIMITS.minWeight}
                      max={SETTINGS_LIMITS.maxWeight}
                      step={0.5}
                      className={inputClass}
                      value={draft.algorithm.scoringWeights.classroomUsage}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          algorithm: {
                            ...draft.algorithm,
                            scoringWeights: {
                              ...draft.algorithm.scoringWeights,
                              classroomUsage: Number(e.currentTarget.value) || 0,
                            },
                          },
                        })
                      }
                    />
                  </label>
                </div>
              </div>

              <label className="mt-2 flex items-center gap-2.5 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--exam-navy)]"
                  checked={draft.algorithm.allowMultiRoomCourses}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      algorithm: {
                        ...draft.algorithm,
                        allowMultiRoomCourses: e.currentTarget.checked,
                      },
                    })
                  }
                />
                {copy.allowMultiRoom}
              </label>
            </section>
          </div>
        )}

        {/* TAB 2: EXAM PERIOD, SLOT LABELS & RELAXATION */}
        {tab === 'period' && (
          <div className="grid gap-4">
            <section className="exam-panel exam-glass">
              <h2>{copy.periodHeading}</h2>
              <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="grid gap-1 text-sm font-medium">
                  {copy.defaultDays}
                  <input
                    type="number"
                    min={SETTINGS_LIMITS.minDays}
                    max={draft.relaxation.maxDaysCount}
                    className={inputClass}
                    value={draft.period.defaultDaysCount}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        period: {
                          ...draft.period,
                          defaultDaysCount: Math.max(
                            1,
                            Math.min(
                              draft.relaxation.maxDaysCount,
                              Number(e.currentTarget.value) || 1,
                            ),
                          ),
                        },
                      })
                    }
                  />
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.defaultSlots}
                  <input
                    type="number"
                    min={SETTINGS_LIMITS.minSlotsPerDay}
                    max={draft.relaxation.maxSlotsPerDay}
                    className={inputClass}
                    value={draft.period.defaultSlotsPerDay}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        period: {
                          ...draft.period,
                          defaultSlotsPerDay: Math.max(
                            1,
                            Math.min(
                              draft.relaxation.maxSlotsPerDay,
                              Number(e.currentTarget.value) || 1,
                            ),
                          ),
                        },
                      })
                    }
                  />
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.startDate}
                  <input
                    type="date"
                    className={inputClass}
                    value={draft.period.startDate ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        period: {
                          ...draft.period,
                          startDate: e.currentTarget.value || null,
                        },
                      })
                    }
                  />
                  <span className="text-xs font-normal text-slate-500">{copy.startDateHint}</span>
                </label>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--exam-navy)]"
                  checked={draft.period.skipWeekends}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      period: { ...draft.period, skipWeekends: e.currentTarget.checked },
                    })
                  }
                />
                {copy.skipWeekends}
              </label>

              <div className="mt-2 border-t border-slate-200 pt-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3>{copy.slotLabelsHeading}</h3>
                  {draft.period.slotLabels.length < SETTINGS_LIMITS.maxSlotsPerDay && (
                    <button
                      type="button"
                      className="exam-secondary-action"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          period: {
                            ...draft.period,
                            slotLabels: [
                              ...draft.period.slotLabels,
                              `Extra slot ${draft.period.slotLabels.length + 1}`,
                            ],
                          },
                        })
                      }
                    >
                      + {copy.addSlotLabel}
                    </button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {draft.period.slotLabels.map((label, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-16 shrink-0 text-xs font-semibold text-slate-600">
                        Slot {idx + 1}
                      </span>
                      <input
                        type="text"
                        className={inputClass}
                        value={label}
                        placeholder={copy.slotLabelPlaceholder}
                        onChange={(e) => {
                          const next = [...draft.period.slotLabels]
                          next[idx] = e.currentTarget.value
                          setDraft({ ...draft, period: { ...draft.period, slotLabels: next } })
                        }}
                      />
                      {draft.period.slotLabels.length > 1 && (
                        <button
                          type="button"
                          className="shrink-0 whitespace-nowrap rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                          onClick={() => {
                            const next = draft.period.slotLabels.filter((_, i) => i !== idx)
                            setDraft({ ...draft, period: { ...draft.period, slotLabels: next } })
                          }}
                        >
                          {copy.removeSlot}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="exam-panel exam-glass">
              <h2>{copy.relaxHeading}</h2>
              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--exam-navy)]"
                  checked={draft.relaxation.enabled}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      relaxation: { ...draft.relaxation, enabled: e.currentTarget.checked },
                    })
                  }
                />
                {copy.relaxEnabled}
              </label>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="grid gap-1 text-sm font-medium">
                  {copy.relaxOrder}
                  <select
                    className={inputClass}
                    disabled={!draft.relaxation.enabled}
                    value={relaxOrderKey(draft.relaxation.order)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        relaxation: {
                          ...draft.relaxation,
                          order: relaxKeyToOrder(e.currentTarget.value),
                        },
                      })
                    }
                  >
                    <option value="slotThenDay">{copy.relaxOrders.slotThenDay}</option>
                    <option value="dayThenSlot">{copy.relaxOrders.dayThenSlot}</option>
                    <option value="slotOnly">{copy.relaxOrders.slotOnly}</option>
                    <option value="dayOnly">{copy.relaxOrders.dayOnly}</option>
                  </select>
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.maxSlots}
                  <input
                    type="number"
                    min={SETTINGS_LIMITS.minSlotsPerDay}
                    max={SETTINGS_LIMITS.maxSlotsPerDay}
                    className={inputClass}
                    value={draft.relaxation.maxSlotsPerDay}
                    onChange={(e) => {
                      const maxSlots = Math.max(
                        1,
                        Math.min(
                          SETTINGS_LIMITS.maxSlotsPerDay,
                          Number(e.currentTarget.value) || 1,
                        ),
                      )
                      setDraft({
                        ...draft,
                        relaxation: { ...draft.relaxation, maxSlotsPerDay: maxSlots },
                        period: {
                          ...draft.period,
                          defaultSlotsPerDay: Math.min(draft.period.defaultSlotsPerDay, maxSlots),
                        },
                      })
                    }}
                  />
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.maxDays}
                  <input
                    type="number"
                    min={SETTINGS_LIMITS.minDays}
                    max={SETTINGS_LIMITS.maxDays}
                    className={inputClass}
                    value={draft.relaxation.maxDaysCount}
                    onChange={(e) => {
                      const maxDays = Math.max(
                        1,
                        Math.min(SETTINGS_LIMITS.maxDays, Number(e.currentTarget.value) || 1),
                      )
                      setDraft({
                        ...draft,
                        relaxation: { ...draft.relaxation, maxDaysCount: maxDays },
                        period: {
                          ...draft.period,
                          defaultDaysCount: Math.min(draft.period.defaultDaysCount, maxDays),
                        },
                      })
                    }}
                  />
                </label>
              </div>
            </section>

            <section className="exam-panel exam-glass border-s-4 border-s-[var(--exam-navy)]">
              <h2>{copy.hardRulesHeading}</h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {copy.hardRules.map((rule) => (
                  <li
                    key={rule.id}
                    className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  >
                    <span className="shrink-0 rounded bg-[var(--exam-navy)] px-1.5 py-0.5 text-xs font-bold text-white">
                      {rule.id}
                    </span>
                    <span className="text-slate-700">{rule.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {/* TAB 3: SYSTEM & EXPORT PREFERENCES */}
        {tab === 'system' && (
          <div className="grid gap-4">
            <section className="exam-panel exam-glass">
              <h2>{copy.systemHeading}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-1 text-sm font-medium">
                  {copy.interfaceLanguage}
                  <select
                    className={inputClass}
                    value={language}
                    onChange={(e) => setLanguage(e.currentTarget.value === 'en' ? 'en' : 'tr')}
                  >
                    <option value="tr">Türkçe (TR)</option>
                    <option value="en">English (EN)</option>
                  </select>
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.schedulerTimeout}
                  <input
                    type="number"
                    min={SETTINGS_LIMITS.minTimeoutSec}
                    max={SETTINGS_LIMITS.maxTimeoutSec}
                    className={inputClass}
                    value={draft.system.schedulerTimeoutSec}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: {
                          ...draft.system,
                          schedulerTimeoutSec: Math.max(
                            SETTINGS_LIMITS.minTimeoutSec,
                            Math.min(
                              SETTINGS_LIMITS.maxTimeoutSec,
                              Number(e.currentTarget.value) || 60,
                            ),
                          ),
                        },
                      })
                    }
                  />
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.institutionName}
                  <input
                    type="text"
                    maxLength={120}
                    className={inputClass}
                    value={draft.system.institutionName}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: { ...draft.system, institutionName: e.currentTarget.value },
                      })
                    }
                  />
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.examTermTitle}
                  <input
                    type="text"
                    maxLength={120}
                    className={inputClass}
                    value={draft.system.examTermTitle}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: { ...draft.system, examTermTitle: e.currentTarget.value },
                      })
                    }
                  />
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.defaultPageSize}
                  <select
                    className={inputClass}
                    value={draft.system.defaultPageSize}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: { ...draft.system, defaultPageSize: Number(e.currentTarget.value) },
                      })
                    }
                  >
                    {SETTINGS_LIMITS.pageSizes.map((size) => (
                      <option key={size} value={size}>
                        {size === 0 ? copy.pageSizeAll : copy.pageSizeRows(size)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            <section className="exam-panel exam-glass">
              <h2>{copy.exportHeading}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-1 text-sm font-medium">
                  {copy.defaultExportFormat}
                  <select
                    className={inputClass}
                    value={draft.export.defaultFormat}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        export: {
                          ...draft.export,
                          defaultFormat: e.currentTarget.value as ExportFormat,
                        },
                      })
                    }
                  >
                    <option value="xlsx">Excel Workbook (.xlsx)</option>
                    <option value="csv">CSV (.csv)</option>
                    <option value="pdf">PDF Report (.pdf)</option>
                  </select>
                </label>

                <label className="grid gap-1 text-sm font-medium">
                  {copy.csvDelimiter}
                  <select
                    className={inputClass}
                    value={draft.export.csvDelimiter}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        export: {
                          ...draft.export,
                          csvDelimiter: e.currentTarget.value === ';' ? ';' : ',',
                        },
                      })
                    }
                  >
                    <option value=",">{copy.csvComma}</option>
                    <option value=";">{copy.csvSemicolon}</option>
                  </select>
                </label>
              </div>

              <div className="mt-2 grid gap-2.5">
                <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--exam-navy)]"
                    checked={draft.export.csvIncludeBom}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        export: { ...draft.export, csvIncludeBom: e.currentTarget.checked },
                      })
                    }
                  />
                  {copy.csvIncludeBom}
                </label>

                <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--exam-navy)]"
                    checked={draft.export.includeSignatureColumn}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        export: {
                          ...draft.export,
                          includeSignatureColumn: e.currentTarget.checked,
                        },
                      })
                    }
                  />
                  {copy.includeSignature}
                </label>

                <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--exam-navy)]"
                    checked={draft.export.includeStudentRostersInFullExport}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        export: {
                          ...draft.export,
                          includeStudentRostersInFullExport: e.currentTarget.checked,
                        },
                      })
                    }
                  />
                  {copy.includeRostersInFull}
                </label>
              </div>
            </section>
          </div>
        )}
      </PageLayout>
    </>
  )
}
