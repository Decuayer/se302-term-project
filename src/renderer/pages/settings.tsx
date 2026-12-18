/**
 * @file settings.tsx
 * @module renderer/pages
 *
 * Responsibility: Algorithm & System Settings screen. Separates section navigation
 * (segmented Tabs) from persistence actions (footer bar with unsaved status, Reset
 * confirmation modal, and Save button). Every setting includes a label, helper text,
 * and explicit unit.
 */
import Head from 'next/head'
import { useState } from 'react'
import {
  ALGORITHM_PRESETS,
  cloneAppSettings,
  SETTINGS_LIMITS,
  type AlgorithmPresetId,
} from '../../core/config/settings'
import type {
  AppSettingsDto,
  CourseOrderingStrategyDto,
  ExportFormat,
  RankingCriterionDto,
  RelaxationStepDto,
  RoomStrategyDto,
  SlotPreferenceDto,
} from '../../shared/ipcTypes'
import { setLanguage, useLanguage } from '../components/LanguageProvider'
import {
  Button,
  Card,
  CardHeader,
  Checkbox,
  FormField,
  Input,
  Modal,
  PageLayout,
  Select,
  Tabs,
} from '../components/ui'
import { useAppStore } from '../store/useAppStore'

const copyByLang = {
  en: {
    tabsLabel: 'Settings sections',
    tabs: {
      algorithm: 'Algorithm & Priorities',
      period: 'Exam Period & Extension',
      system: 'System & Export',
    },
    unsaved: 'Unsaved changes',
    savedStatus: 'All changes saved',
    save: 'Save settings',
    saving: 'Saving…',
    reset: 'Reset to defaults',
    resetModalTitle: 'Reset all settings to defaults?',
    resetModalDescription:
      'This will discard any unsaved edits and restore every algorithm, exam period, and export setting to its default value.',
    resetConfirm: 'Reset to defaults',
    cancel: 'Cancel',
    savedToast: 'Settings saved. They will apply on the next scheduling run and export.',
    resetToast: 'Settings restored to defaults.',
    units: {
      days: 'days',
      slots: 'slots',
      seconds: 'seconds',
      weight: 'weight',
      rows: 'rows',
    },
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
    heuristicsHint:
      'Fine-tune how courses are ordered and how soft optimization goals are weighted.',
    roomStrategy: 'Classroom Optimization Strategy',
    roomStrategyHint: 'Choose whether to spread exams evenly across rooms or reuse active rooms.',
    roomStrategies: {
      balanced: 'Balanced across classrooms (default)',
      minimizeRooms: 'Minimize total active classrooms (reuse used rooms)',
    },
    courseOrdering: 'Course Placement Ordering',
    courseOrderingHint: 'Controls which courses the solver places first during backtracking.',
    courseOrderings: {
      degreeThenSize: 'Highest conflict degree, then largest course (default)',
      sizeThenDegree: 'Largest / most crowded courses first, then conflict degree',
      codeAsc: 'Alphabetical by course code (deterministic)',
    },
    slotPreference: 'Chronological Slot Preference',
    slotPreferenceHint: 'Applies when Chronological Order is evaluated in the priority list.',
    slotPreferences: {
      earliest: 'Earliest days & morning slots first',
      latest: 'Latest days & afternoon slots first',
    },
    dayBalanceWeight: 'Day Balance Weight',
    dayBalanceWeightHint:
      'Higher values emphasize equal daily load; 0 disables day-balance scoring.',
    classroomUsageWeight: 'Classroom Usage Weight',
    classroomUsageWeightHint:
      'Higher values emphasize classroom distribution; 0 disables room-usage scoring.',
    allowMultiRoom: 'Allow splitting large courses across multiple classrooms in the same slot',
    allowMultiRoomHint:
      'Only used when no single classroom is large enough to hold all enrolled students.',
    periodHeading: 'Default Exam Period & Slot Time Labels',
    periodHint: 'Initial period values pre-filled on Import Data and labels shown in all views.',
    defaultDays: 'Default Exam Days',
    defaultDaysHint: 'Initial number of exam days selected on the Import screen.',
    defaultSlots: 'Default Slots per Day',
    defaultSlotsHint: 'Initial number of daily exam sessions selected on the Import screen.',
    startDate: 'Exam Period Start Date (optional)',
    startDateHint:
      'Leave empty to display "Day 1, Day 2…". Set a date to include calendar dates in views and exports.',
    skipWeekends: 'Skip Saturdays & Sundays when computing calendar dates',
    skipWeekendsHint: 'Exam days advance Monday through Friday when a start date is set.',
    slotLabelsHeading: 'Slot Time Labels',
    slotLabelsHint: 'Displayed as row headers in timetables and exported schedules.',
    slotIndexLabel: (n: number) => `Slot ${n}`,
    slotLabelPlaceholder: 'e.g. 09:00–11:00',
    addSlotLabel: 'Add Slot Label',
    removeSlot: 'Remove',
    relaxHeading: 'Automatic Period Extension',
    relaxHint:
      'Controls how the scheduler expands the exam period if the initial period is too tight.',
    relaxEnabled:
      'Automatically expand exam period if no valid schedule exists in the requested period',
    relaxEnabledHint: 'Mandatory student and capacity rules are never relaxed.',
    relaxOrder: 'Expansion Order',
    relaxOrderHint: 'Decides whether extra daily slots or extra exam days are tried first.',
    relaxOrders: {
      slotThenDay: 'Add slots per day first, then add days (default)',
      dayThenSlot: 'Add days first, then add slots per day',
      slotOnly: 'Add slots per day only',
      dayOnly: 'Add days only',
    },
    maxSlots: 'Maximum Slots per Day',
    maxSlotsHint: 'Upper limit for daily exam sessions during automatic extension.',
    maxDays: 'Maximum Exam Days',
    maxDaysHint: 'Upper limit for exam days during automatic extension.',
    hardRulesHeading: 'Mandatory Scheduling Rules (Always Enforced)',
    hardRulesHint: 'Every generated schedule is verified against these rules before display.',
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
    systemHint: 'Configure display language, solver timeout, pagination, and document headers.',
    interfaceLanguage: 'Interface Language',
    interfaceLanguageHint: 'Switches all menus, labels, messages, and the offline Help guide.',
    institutionName: 'Institution Name',
    institutionNameHint: 'Printed in the header of exported PDF and Excel reports.',
    examTermTitle: 'Exam Term Title',
    examTermTitleHint: 'Printed beneath the institution name in exported reports.',
    schedulerTimeout: 'Scheduler Timeout',
    schedulerTimeoutHint: 'Stops a long scheduling search after this duration (5–300 seconds).',
    defaultPageSize: 'Default Table Page Size',
    defaultPageSizeHint: 'Number of rows shown per page in the Courses table.',
    pageSizeAll: 'Show all rows (no pagination)',
    pageSizeRows: (n: number) => `${n} rows per page`,
    exportHeading: 'Export Preferences',
    exportHint: 'Default format and formatting options for CSV, Excel, and PDF exports.',
    defaultExportFormat: 'Default Export Format',
    defaultExportFormatHint: 'Placed first in every Export menu across the application.',
    exportFormats: {
      xlsx: 'Excel Workbook (.xlsx)',
      csv: 'CSV (.csv)',
      pdf: 'PDF Report (.pdf)',
    },
    csvDelimiter: 'CSV Column Delimiter',
    csvDelimiterHint: 'Use semicolon (;) for Turkish/European Microsoft Excel compatibility.',
    csvComma: 'Comma ( , ) — Standard RFC 4180',
    csvSemicolon: 'Semicolon ( ; ) — Turkish / European Excel',
    csvIncludeBom: 'Include UTF-8 BOM in CSV files',
    csvIncludeBomHint: 'Prevents Turkish characters (ç, ğ, ı, İ, ö, ş, ü) from garbling in Excel.',
    includeSignature: 'Include blank Signature column in classroom attendance rosters',
    includeSignatureHint: 'Adds a sign-in column for proctors when exporting room rosters.',
    includeRostersInFull: 'Include detailed classroom attendance rosters in Full Schedule exports',
    includeRostersInFullHint: 'Appends per-room seated student lists to the full schedule package.',
  },
  tr: {
    tabsLabel: 'Ayar bölümleri',
    tabs: {
      algorithm: 'Algoritma ve Öncelikler',
      period: 'Sınav Dönemi ve Genişletme',
      system: 'Sistem ve Dışa Aktarma',
    },
    unsaved: 'Kaydedilmemiş değişiklikler var',
    savedStatus: 'Tüm değişiklikler kaydedildi',
    save: 'Ayarları kaydet',
    saving: 'Kaydediliyor…',
    reset: 'Varsayılanlara sıfırla',
    resetModalTitle: 'Tüm ayarlar varsayılanlara sıfırlansın mı?',
    resetModalDescription:
      'Bu işlem kaydedilmemiş düzenlemeleri siler ve tüm algoritma, sınav dönemi ve dışa aktarma ayarlarını başlangıç değerlerine döndürür.',
    resetConfirm: 'Varsayılanlara sıfırla',
    cancel: 'Vazgeç',
    savedToast:
      'Ayarlar kaydedildi. Bir sonraki planlama ve dışa aktarma işleminde geçerli olacaktır.',
    resetToast: 'Ayarlar varsayılan değerlere döndürüldü.',
    units: {
      days: 'gün',
      slots: 'oturum',
      seconds: 'saniye',
      weight: 'ağırlık',
      rows: 'satır',
    },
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
    heuristicsHint: 'Ders yerleştirme sırasını ve esnek optimizasyon ağırlıklarını ince ayarlayın.',
    roomStrategy: 'Derslik Optimizasyon Stratejisi',
    roomStrategyHint:
      'Sınavların dersliklere eşit dağıtılacağını veya aktif dersliklerin tekrar kullanılacağını seçin.',
    roomStrategies: {
      balanced: 'Derslikler arası dengeli dağıtım (varsayılan)',
      minimizeRooms: 'Minimum aktif derslik sayısı (kullanılan derslikleri tekrar kullan)',
    },
    courseOrdering: 'Ders Yerleştirme Sıralaması',
    courseOrderingHint: 'Geri izleme aramasında hangi derslerin önce yerleştirileceğini belirler.',
    courseOrderings: {
      degreeThenSize: 'En yüksek çakışma derecesi, sonra en kalabalık ders (varsayılan)',
      sizeThenDegree: 'Önce en kalabalık dersler, sonra çakışma derecesi',
      codeAsc: 'Ders koduna göre alfabetik (deterministik)',
    },
    slotPreference: 'Zaman / Oturum Yönü Tercihi',
    slotPreferenceHint: 'Öncelik listesinde Zaman / Oturum Sırası değerlendirilirken kullanılır.',
    slotPreferences: {
      earliest: 'Önce erken günler ve sabah oturumları',
      latest: 'Önce geç günler ve öğleden sonra oturumları',
    },
    dayBalanceWeight: 'Gün Dengesi Ağırlığı',
    dayBalanceWeightHint:
      'Yüksek değerler günlere eşit dağılımı vurgular; 0 yapılırsa gün dengesi puanı devre dışı kalır.',
    classroomUsageWeight: 'Derslik Kullanım Ağırlığı',
    classroomUsageWeightHint:
      'Yüksek değerler derslik dağılımını vurgular; 0 yapılırsa derslik puanı devre dışı kalır.',
    allowMultiRoom:
      'Tek dersliğe sığmayan derslerin aynı oturumda birden fazla dersliğe bölünmesine izin ver',
    allowMultiRoomHint:
      'Yalnızca tüm kayıtlı öğrencileri tek başına alabilen bir derslik yoksa uygulanır.',
    periodHeading: 'Varsayılan Sınav Dönemi ve Oturum Saatleri',
    periodHint:
      'Veri İçe Aktar ekranındaki başlangıç değerleri ve çizelgelerdeki oturum etiketleri.',
    defaultDays: 'Varsayılan Sınav Günü Sayısı',
    defaultDaysHint: 'Veri İçe Aktar ekranında varsayılan olarak seçilen sınav günü sayısı.',
    defaultSlots: 'Varsayılan Günlük Oturum Sayısı',
    defaultSlotsHint: 'Veri İçe Aktar ekranında varsayılan olarak seçilen günlük oturum sayısı.',
    startDate: 'Sınav Dönemi Başlangıç Tarihi (opsiyonel)',
    startDateHint:
      'Boş bırakılırsa "1. gün, 2. gün…" gösterilir. Tarih girilirse görünümlerde ve çıktılarda takvim tarihleri yer alır.',
    skipWeekends: 'Takvim tarihleri hesaplanırken Cumartesi ve Pazar günlerini atla',
    skipWeekendsHint: 'Başlangıç tarihi girildiğinde sınav günleri yalnızca hafta içi ilerler.',
    slotLabelsHeading: 'Oturum Saat Etiketleri',
    slotLabelsHint: 'Çizelgelerde ve dışa aktarılan belgelerde satır başlığı olarak görünür.',
    slotIndexLabel: (n: number) => `Oturum ${n}`,
    slotLabelPlaceholder: 'örn. 09:00–11:00',
    addSlotLabel: 'Oturum Etiketi Ekle',
    removeSlot: 'Kaldır',
    relaxHeading: 'Otomatik Dönem Genişletme Politikası',
    relaxHint: 'İstenen dönem yetersiz kaldığında çözücünün dönemi nasıl büyüteceğini belirler.',
    relaxEnabled: 'İstenen dönemde geçerli çözüm bulunamazsa sınav dönemini otomatik genişlet',
    relaxEnabledHint: 'Zorunlu öğrenci ve kapasite kuralları hiçbir zaman esnetilmez.',
    relaxOrder: 'Genişletme Sırası',
    relaxOrderHint: 'Önce ek günlük oturum mu yoksa ek sınav günü mü deneneceğini belirler.',
    relaxOrders: {
      slotThenDay: 'Önce günlük oturum ekle, sonra gün ekle (varsayılan)',
      dayThenSlot: 'Önce gün ekle, sonra günlük oturum ekle',
      slotOnly: 'Sadece günlük oturum ekle',
      dayOnly: 'Sadece gün ekle',
    },
    maxSlots: 'Maksimum Günlük Oturum Sayısı',
    maxSlotsHint: 'Otomatik genişletme sırasında ulaşılabilecek en yüksek günlük oturum sayısı.',
    maxDays: 'Maksimum Sınav Günü Sayısı',
    maxDaysHint: 'Otomatik genişletme sırasında ulaşılabilecek en yüksek sınav günü sayısı.',
    hardRulesHeading: 'Zorunlu Sınav Planlama Kuralları (Asla Esnetilmez)',
    hardRulesHint: 'Üretilen her çizelge gösterilmeden önce bu kurallara göre doğrulanır.',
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
    systemHint: 'Arayüz dili, çözücü zaman aşımı, tablo sayfalama ve dışa aktarma başlıkları.',
    interfaceLanguage: 'Arayüz Dili',
    interfaceLanguageHint: 'Tüm menü, etiket, mesaj ve çevrimdışı Yardım kılavuzunu değiştirir.',
    institutionName: 'Kurum Adı',
    institutionNameHint: 'Dışa aktarılan PDF ve Excel raporlarının üst bilgisinde görünür.',
    examTermTitle: 'Sınav Dönemi Başlığı',
    examTermTitleHint: 'Dışa aktarılan raporlarda kurum adının altında yer alır.',
    schedulerTimeout: 'Çözücü Zaman Aşımı',
    schedulerTimeoutHint: 'Uzun süren planlama aramasını bu süre sonunda durdurur (5–300 saniye).',
    defaultPageSize: 'Varsayılan Tablo Sayfalama Boyutu',
    defaultPageSizeHint: 'Dersler tablosunda sayfa başına gösterilecek satır sayısı.',
    pageSizeAll: 'Tüm satırları göster (sayfalama yok)',
    pageSizeRows: (n: number) => `Sayfa başına ${n} satır`,
    exportHeading: 'Dışa Aktarma Tercihleri',
    exportHint: 'CSV, Excel ve PDF dışa aktarımları için varsayılan biçim ve seçenekler.',
    defaultExportFormat: 'Varsayılan Dışa Aktarma Formatı',
    defaultExportFormatHint: 'Uygulamadaki tüm Dışa Aktar menülerinde ilk sırada yer alır.',
    exportFormats: {
      xlsx: 'Excel Çalışma Kitabı (.xlsx)',
      csv: 'CSV (.csv)',
      pdf: 'PDF Raporu (.pdf)',
    },
    csvDelimiter: 'CSV Sütun Ayırıcısı',
    csvDelimiterHint:
      'Türkçe / Avrupa Microsoft Excel uyumluluğu için noktalı virgül (;) önerilir.',
    csvComma: 'Virgül ( , ) — Standart RFC 4180',
    csvSemicolon: 'Noktalı Virgül ( ; ) — Türkçe / Avrupa Excel',
    csvIncludeBom: 'CSV dosyalarına UTF-8 BOM ekle',
    csvIncludeBomHint: 'Excel’de Türkçe karakterlerin (ç, ğ, ı, İ, ö, ş, ü) bozulmasını önler.',
    includeSignature: 'Derslik yoklama listelerinde boş İmza sütunu bulundur',
    includeSignatureHint: 'Gözetmen yoklama listelerine öğrenci imza sütunu ekler.',
    includeRostersInFull: 'Tam Çizelge dışa aktarımına detaylı yoklama listelerini dahil et',
    includeRostersInFullHint: 'Tam sınav paketine derslik bazlı öğrenci oturma listelerini ekler.',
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
  const [resetModalOpen, setResetModalOpen] = useState(false)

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
        pushToast('error', result.error.message, undefined, { errorCode: result.error.code })
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmReset() {
    setResetModalOpen(false)
    setSaving(true)
    try {
      const result = await resetSettings()
      if (result.ok) {
        setDraftOverride(null)
        pushToast('info', copy.resetToast)
      } else {
        pushToast('error', result.error.message, undefined, { errorCode: result.error.code })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Head>
        <title>{`${text.settings} - Exam Scheduler`}</title>
      </Head>
      <PageLayout title={text.settings} description={text.settingsSubtitle}>
        {/* Dedicated In-Page Section Navigation (separated from actions) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            ariaLabel={copy.tabsLabel}
            variant="segmented"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'algorithm', label: copy.tabs.algorithm },
              { value: 'period', label: copy.tabs.period },
              { value: 'system', label: copy.tabs.system },
            ]}
          />
        </div>

        {/* TAB 1: ALGORITHM & PRIORITIES */}
        {tab === 'algorithm' && (
          <div className="grid w-full min-w-0 gap-5" role="tabpanel">
            <Card>
              <CardHeader title={copy.presetsHeading} description={copy.presetsHint} />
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
                      aria-pressed={active}
                      onClick={() => applyPreset(presetId)}
                      className={[
                        'grid content-start gap-1.5 rounded-[12px] border p-3.5 text-start transition-colors',
                        active
                          ? 'border-[var(--color-accent-500)] bg-[var(--color-accent-50)] ring-1 ring-[var(--color-accent-500)]'
                          : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] hover:border-[var(--color-primary-500)]',
                      ].join(' ')}
                    >
                      <span className="text-sm font-semibold text-[var(--color-primary-900)]">
                        {copy.presets[presetId].title}
                      </span>
                      <span className="type-caption text-[var(--color-ink-secondary)]">
                        {copy.presets[presetId].desc}
                      </span>
                    </button>
                  )
                })}
              </div>
            </Card>

            <Card aria-labelledby="lex-priority-heading">
              <CardHeader
                title={copy.lexHeading}
                description={copy.lexHint}
                headingId="lex-priority-heading"
              />

              <div className="flex flex-wrap items-center gap-1.5 rounded-[12px] border border-[var(--color-primary-200)] bg-[var(--color-primary-50)] px-3.5 py-2.5 text-xs font-semibold text-[var(--color-primary-900)]">
                {draft.algorithm.priorityOrder.map((criterion, index) => (
                  <span key={criterion} className="inline-flex items-center gap-1.5">
                    <span className="rounded-[var(--radius-control)] bg-[var(--color-surface-card)] px-2.5 py-1 shadow-2xs">
                      {index + 1}. {copy.criteria[criterion].title}
                    </span>
                    {index < draft.algorithm.priorityOrder.length - 1 && (
                      <span aria-hidden="true" className="text-[var(--color-accent-700)]">
                        →
                      </span>
                    )}
                  </span>
                ))}
              </div>

              <ol className="grid gap-2.5" data-testid="lexicographic-priority-list">
                {draft.algorithm.priorityOrder.map((criterion: RankingCriterionDto, index) => (
                  <li
                    key={criterion}
                    data-criterion={criterion}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-4 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--color-primary-900)] text-sm font-bold text-white tabular-nums">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--color-ink-primary)]">
                          {copy.criteria[criterion].title}{' '}
                          <span className="type-caption ms-1 font-normal">
                            ({copy.priorityRank(index + 1)})
                          </span>
                        </p>
                        <p className="type-caption mt-0.5 text-[var(--color-ink-secondary)]">
                          {copy.criteria[criterion].desc}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={index === 0}
                        aria-label={`${copy.moveUp}: ${copy.criteria[criterion].title}`}
                        onClick={() => moveCriterion(index, -1)}
                      >
                        ↑ {copy.moveUp}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={index === draft.algorithm.priorityOrder.length - 1}
                        aria-label={`${copy.moveDown}: ${copy.criteria[criterion].title}`}
                        onClick={() => moveCriterion(index, 1)}
                      >
                        ↓ {copy.moveDown}
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>

            <Card>
              <CardHeader title={copy.heuristicsHeading} description={copy.heuristicsHint} />
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label={copy.roomStrategy}
                  htmlFor="setting-room-strategy"
                  helperText={copy.roomStrategyHint}
                >
                  <Select
                    id="setting-room-strategy"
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
                  </Select>
                </FormField>

                <FormField
                  label={copy.courseOrdering}
                  htmlFor="setting-course-ordering"
                  helperText={copy.courseOrderingHint}
                >
                  <Select
                    id="setting-course-ordering"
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
                  </Select>
                </FormField>

                <FormField
                  label={copy.slotPreference}
                  htmlFor="setting-slot-preference"
                  helperText={copy.slotPreferenceHint}
                >
                  <Select
                    id="setting-slot-preference"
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
                  </Select>
                </FormField>

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    label={copy.dayBalanceWeight}
                    htmlFor="setting-day-weight"
                    unit={copy.units.weight}
                    helperText={copy.dayBalanceWeightHint}
                  >
                    <Input
                      id="setting-day-weight"
                      type="number"
                      min={SETTINGS_LIMITS.minWeight}
                      max={SETTINGS_LIMITS.maxWeight}
                      step={0.5}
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
                  </FormField>

                  <FormField
                    label={copy.classroomUsageWeight}
                    htmlFor="setting-room-weight"
                    unit={copy.units.weight}
                    helperText={copy.classroomUsageWeightHint}
                  >
                    <Input
                      id="setting-room-weight"
                      type="number"
                      min={SETTINGS_LIMITS.minWeight}
                      max={SETTINGS_LIMITS.maxWeight}
                      step={0.5}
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
                  </FormField>
                </div>
              </div>

              <div className="border-t border-[var(--color-border-subtle)] pt-3">
                <Checkbox
                  label={copy.allowMultiRoom}
                  helperText={copy.allowMultiRoomHint}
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
              </div>
            </Card>
          </div>
        )}

        {/* TAB 2: EXAM PERIOD, SLOT LABELS & AUTOMATIC EXTENSION */}
        {tab === 'period' && (
          <div className="grid w-full min-w-0 gap-5" role="tabpanel">
            <Card>
              <CardHeader title={copy.periodHeading} description={copy.periodHint} />
              <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <FormField
                  label={copy.defaultDays}
                  htmlFor="setting-default-days"
                  unit={copy.units.days}
                  helperText={copy.defaultDaysHint}
                >
                  <Input
                    id="setting-default-days"
                    type="number"
                    min={SETTINGS_LIMITS.minDays}
                    max={draft.relaxation.maxDaysCount}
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
                </FormField>

                <FormField
                  label={copy.defaultSlots}
                  htmlFor="setting-default-slots"
                  unit={copy.units.slots}
                  helperText={copy.defaultSlotsHint}
                >
                  <Input
                    id="setting-default-slots"
                    type="number"
                    min={SETTINGS_LIMITS.minSlotsPerDay}
                    max={draft.relaxation.maxSlotsPerDay}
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
                </FormField>

                <FormField
                  label={copy.startDate}
                  htmlFor="setting-start-date"
                  helperText={copy.startDateHint}
                >
                  <Input
                    id="setting-start-date"
                    type="date"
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
                </FormField>
              </div>

              <Checkbox
                label={copy.skipWeekends}
                helperText={copy.skipWeekendsHint}
                checked={draft.period.skipWeekends}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    period: { ...draft.period, skipWeekends: e.currentTarget.checked },
                  })
                }
              />

              <div className="border-t border-[var(--color-border-subtle)] pt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--color-primary-900)]">
                      {copy.slotLabelsHeading}
                    </h3>
                    <p className="type-caption">{copy.slotLabelsHint}</p>
                  </div>
                  {draft.period.slotLabels.length < SETTINGS_LIMITS.maxSlotsPerDay && (
                    <Button
                      variant="secondary"
                      size="sm"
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
                    </Button>
                  )}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {draft.period.slotLabels.map((label, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <label
                        htmlFor={`slot-label-${idx}`}
                        className="w-20 shrink-0 text-xs font-semibold text-[var(--color-ink-secondary)]"
                      >
                        {copy.slotIndexLabel(idx + 1)}
                      </label>
                      <Input
                        id={`slot-label-${idx}`}
                        type="text"
                        value={label}
                        placeholder={copy.slotLabelPlaceholder}
                        onChange={(e) => {
                          const next = [...draft.period.slotLabels]
                          next[idx] = e.currentTarget.value
                          setDraft({ ...draft, period: { ...draft.period, slotLabels: next } })
                        }}
                      />
                      {draft.period.slotLabels.length > 1 && (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            const next = draft.period.slotLabels.filter((_, i) => i !== idx)
                            setDraft({ ...draft, period: { ...draft.period, slotLabels: next } })
                          }}
                        >
                          {copy.removeSlot}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader title={copy.relaxHeading} description={copy.relaxHint} />
              <Checkbox
                label={copy.relaxEnabled}
                helperText={copy.relaxEnabledHint}
                checked={draft.relaxation.enabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    relaxation: { ...draft.relaxation, enabled: e.currentTarget.checked },
                  })
                }
              />

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  label={copy.relaxOrder}
                  htmlFor="setting-relax-order"
                  helperText={copy.relaxOrderHint}
                >
                  <Select
                    id="setting-relax-order"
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
                  </Select>
                </FormField>

                <FormField
                  label={copy.maxSlots}
                  htmlFor="setting-max-slots"
                  unit={copy.units.slots}
                  helperText={copy.maxSlotsHint}
                >
                  <Input
                    id="setting-max-slots"
                    type="number"
                    min={SETTINGS_LIMITS.minSlotsPerDay}
                    max={SETTINGS_LIMITS.maxSlotsPerDay}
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
                </FormField>

                <FormField
                  label={copy.maxDays}
                  htmlFor="setting-max-days"
                  unit={copy.units.days}
                  helperText={copy.maxDaysHint}
                >
                  <Input
                    id="setting-max-days"
                    type="number"
                    min={SETTINGS_LIMITS.minDays}
                    max={SETTINGS_LIMITS.maxDays}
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
                </FormField>
              </div>
            </Card>

            <Card className="border-s-4 border-s-[var(--color-primary-900)]">
              <CardHeader title={copy.hardRulesHeading} description={copy.hardRulesHint} />
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {copy.hardRules.map((rule) => (
                  <li
                    key={rule.id}
                    className="flex items-start gap-2.5 rounded-[12px] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] px-3.5 py-2.5 text-sm"
                  >
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--color-primary-900)] text-xs font-bold text-white">
                      {rule.id}
                    </span>
                    <span className="text-[var(--color-ink-secondary)]">{rule.text}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}

        {/* TAB 3: SYSTEM & EXPORT PREFERENCES */}
        {tab === 'system' && (
          <div className="grid w-full min-w-0 gap-5" role="tabpanel">
            <Card>
              <CardHeader title={copy.systemHeading} description={copy.systemHint} />
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label={copy.interfaceLanguage}
                  htmlFor="setting-language"
                  helperText={copy.interfaceLanguageHint}
                >
                  <Select
                    id="setting-language"
                    value={language}
                    onChange={(e) => setLanguage(e.currentTarget.value === 'en' ? 'en' : 'tr')}
                  >
                    <option value="tr">Türkçe (TR)</option>
                    <option value="en">English (EN)</option>
                  </Select>
                </FormField>

                <FormField
                  label={copy.schedulerTimeout}
                  htmlFor="setting-timeout"
                  unit={copy.units.seconds}
                  helperText={copy.schedulerTimeoutHint}
                >
                  <Input
                    id="setting-timeout"
                    type="number"
                    min={SETTINGS_LIMITS.minTimeoutSec}
                    max={SETTINGS_LIMITS.maxTimeoutSec}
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
                </FormField>

                <FormField
                  label={copy.institutionName}
                  htmlFor="setting-institution"
                  helperText={copy.institutionNameHint}
                >
                  <Input
                    id="setting-institution"
                    type="text"
                    maxLength={120}
                    value={draft.system.institutionName}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: { ...draft.system, institutionName: e.currentTarget.value },
                      })
                    }
                  />
                </FormField>

                <FormField
                  label={copy.examTermTitle}
                  htmlFor="setting-term-title"
                  helperText={copy.examTermTitleHint}
                >
                  <Input
                    id="setting-term-title"
                    type="text"
                    maxLength={120}
                    value={draft.system.examTermTitle}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        system: { ...draft.system, examTermTitle: e.currentTarget.value },
                      })
                    }
                  />
                </FormField>

                <FormField
                  label={copy.defaultPageSize}
                  htmlFor="setting-page-size"
                  unit={copy.units.rows}
                  helperText={copy.defaultPageSizeHint}
                >
                  <Select
                    id="setting-page-size"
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
                  </Select>
                </FormField>
              </div>
            </Card>

            <Card>
              <CardHeader title={copy.exportHeading} description={copy.exportHint} />
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label={copy.defaultExportFormat}
                  htmlFor="setting-export-format"
                  helperText={copy.defaultExportFormatHint}
                >
                  <Select
                    id="setting-export-format"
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
                    <option value="xlsx">{copy.exportFormats.xlsx}</option>
                    <option value="csv">{copy.exportFormats.csv}</option>
                    <option value="pdf">{copy.exportFormats.pdf}</option>
                  </Select>
                </FormField>

                <FormField
                  label={copy.csvDelimiter}
                  htmlFor="setting-csv-delimiter"
                  helperText={copy.csvDelimiterHint}
                >
                  <Select
                    id="setting-csv-delimiter"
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
                  </Select>
                </FormField>
              </div>

              <div className="grid gap-3 border-t border-[var(--color-border-subtle)] pt-3">
                <Checkbox
                  label={copy.csvIncludeBom}
                  helperText={copy.csvIncludeBomHint}
                  checked={draft.export.csvIncludeBom}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      export: { ...draft.export, csvIncludeBom: e.currentTarget.checked },
                    })
                  }
                />

                <Checkbox
                  label={copy.includeSignature}
                  helperText={copy.includeSignatureHint}
                  checked={draft.export.includeSignatureColumn}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      export: { ...draft.export, includeSignatureColumn: e.currentTarget.checked },
                    })
                  }
                />

                <Checkbox
                  label={copy.includeRostersInFull}
                  helperText={copy.includeRostersInFullHint}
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
              </div>
            </Card>
          </div>
        )}

        {/* Dedicated Footer Action Bar (clearly separated from section tabs) */}
        <Card
          as="div"
          padding="none"
          className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-[var(--color-surface-card)] px-5 py-3.5 shadow-[var(--shadow-elevated)]"
          data-testid="settings-footer-bar"
        >
          <p
            role="status"
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-secondary)]"
          >
            <span
              aria-hidden="true"
              className={[
                'h-2.5 w-2.5 rounded-full',
                isDirty ? 'bg-[var(--color-accent-500)]' : 'bg-[var(--color-success-700)]',
              ].join(' ')}
            />
            <span>{isDirty ? copy.unsaved : copy.savedStatus}</span>
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="md"
              disabled={saving}
              onClick={() => setResetModalOpen(true)}
            >
              {copy.reset}
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={saving}
              disabled={saving || !isDirty}
              onClick={() => void handleSave()}
            >
              {saving ? copy.saving : copy.save}
            </Button>
          </div>
        </Card>

        <Modal
          open={resetModalOpen}
          title={copy.resetModalTitle}
          description={copy.resetModalDescription}
          onClose={() => setResetModalOpen(false)}
          closeLabel={copy.cancel}
          size="sm"
          testId="settings-reset-modal"
          footer={
            <>
              <Button variant="secondary" onClick={() => setResetModalOpen(false)}>
                {copy.cancel}
              </Button>
              <Button variant="danger" onClick={() => void handleConfirmReset()}>
                {copy.resetConfirm}
              </Button>
            </>
          }
        >
          <p className="type-small text-[var(--color-ink-secondary)]">
            {copy.resetModalDescription}
          </p>
        </Modal>
      </PageLayout>
    </>
  )
}
