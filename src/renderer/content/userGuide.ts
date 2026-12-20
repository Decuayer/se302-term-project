/**
 * @file userGuide.ts
 * @module renderer/content
 *
 * Responsibility: Complete offline bilingual (EN/TR) user guide data for the Help page:
 * 10 structured sections with tables, CSV code examples, localized screenshot references,
 * a plain-language glossary (with muted internal reference codes), troubleshooting guide,
 * 10 FAQs, and keyboard shortcuts.
 *
 * Owner: Kutluay Aydın (Frontend - Import & Dashboard) - D5-6 (#21)
 */
import type { Language } from './messages'

export interface GuideTable {
  caption?: string
  headers: string[]
  rows: string[][]
}

export interface GuideCodeExample {
  title: string
  filename: string
  code: string
  note?: string
}

export interface GuideScreenshot {
  slug:
    'home' | 'dashboard' | 'import' | 'students' | 'courses' | 'classrooms' | 'daily' | 'settings'
  alt: string
  caption: string
}

export interface GuideGlossaryItem {
  term: string
  description: string
  referenceCode?: string
}

export interface GuideFaqItem {
  question: string
  answer: string
}

export interface GuideSectionCopy {
  title: string
  body: string
  bullets?: string[]
  tables?: GuideTable[]
  examples?: GuideCodeExample[]
  screenshots?: GuideScreenshot[]
  glossary?: GuideGlossaryItem[]
  faqs?: GuideFaqItem[]
}

export interface GuideSection {
  id: string
  copy: Record<Language, GuideSectionCopy>
}

export const USER_GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'getting-started',
    copy: {
      en: {
        title: 'Getting Started',
        body: 'Exam Scheduler helps Student Affairs import student, course, classroom, and attendance lists, generate a conflict-free exam timetable, inspect every view, and export ready-to-share documents. The desktop application runs 100% offline—no internet connection, external database, or runtime setup is required.',
        bullets: [
          'Start from Home and select Get Started for a step-by-step import wizard, or jump directly to Import Data in the sidebar.',
          'In Overview, select an exam date and session. Select a building or floor to inspect each room. Room occupancy counts unique occupied physical rooms. Seat utilization divides assigned students by physical capacity. ONLINE is excluded from both. Period utilization counts occupied room sessions across all dates and times.',
          'Search SE302 or SE 302 in any course filter. Use the same original spelling in the course and attendance files. Filters do not change exports.',
          'Open Dashboard from Home at any time to monitor file readiness, scheduling statistics, automatic period adjustments, and quick export links.',
          'Switch between Turkish (TR) and English (EN) at the bottom of the sidebar. You can also collapse the sidebar to icon-only mode for extra table width on compact screens.',
        ],
        screenshots: [
          {
            slug: 'home',
            alt: 'Exam Scheduler Home screen with guided setup checklist',
            caption:
              'Home screen showing the 4-step dataset checklist and quick navigation to the Dashboard.',
          },
        ],
      },
      tr: {
        title: 'Başlangıç',
        body: 'Exam Scheduler, Öğrenci İşleri ekiplerinin öğrenci, ders, derslik ve devam listelerini içe aktarmasına, çakışmasız sınav çizelgesi üretmesine, tüm görünümleri incelemesine ve paylaşıma hazır belgeler dışa aktarmasına yardımcı olur. Masaüstü uygulaması tamamen çevrimdışı çalışır; internet bağlantısı, harici veritabanı veya ek kurulum gerektirmez.',
        bullets: [
          'Dört veri dosyasını adım adım yüklemek için Ana Sayfa’da Başlayalım’ı seçin veya yan menüden doğrudan Veri İçe Aktar ekranına geçin.',
          'Genel Bakış ekranında tarih ve oturum seçin. Derslikleri incelemek için bina veya kata tıklayın. Derslik doluluğu benzersiz dolu dersliklerin oranıdır. Koltuk kullanımı yerleştirilen öğrenci sayısının kapasiteye oranıdır. ONLINE bu hesaplara katılmaz. Dönem kullanımı tüm gün ve oturumlardaki dolu derslikleri esas alır.',
          'Ders filtrelerinde SE302 veya SE 302 arayabilirsiniz. Dersler ve devam listelerinde kodun aynı yazımını kullanın. Filtreler dışa aktarılan verileri değiştirmez.',
          'Dosya hazırlık durumunu, planlama istatistiklerini, dönem genişletmelerini ve hızlı dışa aktarma seçeneklerini görmek için Ana Sayfa’dan Kontrol Paneli’ni açın.',
          'Yan menünün altından Türkçe (TR) ve İngilizce (EN) arasında geçiş yapabilirsiniz. Küçük ekranlarda tablolara daha fazla yer açmak için yan menüyü simge moduna daraltabilirsiniz.',
        ],
        screenshots: [
          {
            slug: 'home',
            alt: 'Adım adım kurulum listesini gösteren Exam Scheduler Ana Sayfası',
            caption:
              'Dört adımlı veri kontrol listesini ve Kontrol Paneli bağlantısını gösteren Ana Sayfa.',
          },
        ],
      },
    },
  },
  {
    id: 'input-files',
    copy: {
      en: {
        title: 'Preparing Input Files',
        body: 'Prepare four UTF-8 encoded CSV (or .txt) files. On Import Data, click Choose file or drag and drop each file onto its matching card. You can also edit imported data directly inside the app with the Post-Import Data Editor and export the edited CSVs back to disk. Add students, courses and classrooms there, then regenerate the schedule. Building and floor overrides are local display preferences for that classroom file. Leave both fields blank to restore automatic classification. In Overview, choose Manage Buildings to create floors or assign rooms. Settings includes an optional campus preset.',
        tables: [
          {
            caption: 'Required input files and validation rules',
            headers: [
              'Dataset',
              'Accepted extension',
              'Heading rule',
              'Accepted format',
              'Common rejection reasons',
            ],
            rows: [
              [
                'Students',
                '.csv or .txt (UTF-8)',
                'Optional heading line',
                'One unique student ID per line (no spaces or commas)',
                'Empty file, non-UTF-8 encoding, spaces inside IDs, or dropped on wrong card',
              ],
              [
                'Courses',
                '.csv or .txt (UTF-8)',
                'Optional heading line',
                'One course code per line, such as SE 302 or CE323',
                'Empty file, commas or a different file type',
              ],
              [
                'Classrooms',
                '.csv or .txt (UTF-8)',
                'Heading must contain at least one space before ";"',
                'roomId;capacity with a positive whole number, e.g. M 403;40',
                'Heading without a space, missing ";", zero/negative/text capacity (e.g. "forty")',
              ],
              [
                'Attendance Lists',
                '.csv or .txt (UTF-8)',
                'Optional heading line',
                'Course code line followed by bracketed student IDs separated by commas, semicolons, or spaces',
                'Student ID or course code missing from the Students or Courses files',
              ],
            ],
          },
        ],
        examples: [
          {
            title: 'Students file',
            filename: 'AllStudents.csv',
            code: `ALL OF THE STUDENTS IN THE SYSTEM\nStd_ID_001\nStd_ID_002\nStd_ID_003`,
          },
          {
            title: 'Courses file',
            filename: 'AllCourses.csv',
            code: `ALL OF THE COURSES IN THE SYSTEM\nCourseCode_01\nCourseCode_02\nCourseCode_03`,
          },
          {
            title: 'Classrooms file',
            filename: 'AllClassroomsAndTheirCapacities.csv',
            code: `ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM\nClassroom_01;40\nClassroom_02;60\nClassroom_03;80`,
            note: 'The first field of the heading line must contain a space so it is recognized as a header rather than a classroom row.',
          },
          {
            title: 'Attendance Lists file',
            filename: 'AllAttendanceLists.csv',
            code: `CourseCode_01\n['Std_ID_001', 'Std_ID_002', 'Std_ID_003']\n\nCourseCode_02\n['Std_ID_002', 'Std_ID_003']`,
            note: 'Entries inside brackets may be separated by commas, semicolons, or spaces, and long lists may span multiple lines.',
          },
        ],
        screenshots: [
          {
            slug: 'import',
            alt: 'Import Data screen with four accepted dataset cards and editing actions',
            caption: 'Accepted files, record counts and editing controls.',
          },
        ],
      },
      tr: {
        title: 'Veri Dosyalarını Hazırlama',
        body: 'UTF-8 kodlamalı dört CSV (veya .txt) dosyası hazırlayın. Veri İçe Aktar sayfasında Dosya Seç’e tıklayın veya her dosyayı ilgili kartın üzerine sürükleyip bırakın. Ayrıca İçe Aktarım Sonrası Veri Düzenleyici ile verileri doğrudan uygulama içinde düzenleyip CSV olarak dışa aktarabilirsiniz. Öğrenci, ders ve derslik ekledikten sonra programı yeniden oluşturun. Bina ve kat tercihleri derslik dosyasına göre bu cihazda saklanır. Otomatik sınıflandırmaya dönmek için iki alanı boş bırakın. Genel Bakış ekranında Binaları Yönet ile kat ekleyebilir ve derslik atayabilirsiniz. Ayarlar üzerinden isteğe bağlı kampüs ön ayarını yönetebilirsiniz.',
        tables: [
          {
            caption: 'Gerekli girdi dosyaları ve doğrulama kuralları',
            headers: [
              'Veri kümesi',
              'Kabul edilen uzantı',
              'Başlık kuralı',
              'Kabul edilen biçim',
              'Yaygın reddedilme nedenleri',
            ],
            rows: [
              [
                'Öğrenciler',
                '.csv veya .txt (UTF-8)',
                'İsteğe bağlı başlık satırı',
                'Her satırda benzersiz bir öğrenci numarası (boşluk/virgül yok)',
                'Boş dosya, UTF-8 olmayan kodlama, numara içinde boşluk veya yanlış karta bırakma',
              ],
              [
                'Dersler',
                '.csv veya .txt (UTF-8)',
                'İsteğe bağlı başlık satırı',
                'Her satırda SE 302 veya CE323 gibi tek bir ders kodu',
                'Boş dosya, virgül veya yanlış dosya türü',
              ],
              [
                'Derslikler',
                '.csv veya .txt (UTF-8)',
                'Başlığın ";" öncesi kısmı en az bir boşluk içermelidir',
                'derslikKodu;kapasite (kapasite pozitif tam sayı)',
                'Boşluksuz başlık, ";" eksikliği, sıfır/negatif veya metin kapasite (ör. "kırk")',
              ],
              [
                'Devam Listeleri',
                '.csv veya .txt (UTF-8)',
                'İsteğe bağlı başlık satırı',
                'Ders kodu satırı ve ardından virgül, noktalı virgül veya boşlukla ayrılmış köşeli parantezli öğrenci listesi',
                'Öğrenciler veya Dersler dosyasında bulunmayan öğrenci/ders koduna başvurulması',
              ],
            ],
          },
        ],
        examples: [
          {
            title: 'Öğrenciler dosyası',
            filename: 'AllStudents.csv',
            code: `ALL OF THE STUDENTS IN THE SYSTEM\nStd_ID_001\nStd_ID_002\nStd_ID_003`,
          },
          {
            title: 'Dersler dosyası',
            filename: 'AllCourses.csv',
            code: `ALL OF THE COURSES IN THE SYSTEM\nCourseCode_01\nCourseCode_02\nCourseCode_03`,
          },
          {
            title: 'Derslikler dosyası',
            filename: 'AllClassroomsAndTheirCapacities.csv',
            code: `ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM\nClassroom_01;40\nClassroom_02;60\nClassroom_03;80`,
            note: 'Başlık satırının noktalı virgülden önceki kısmı en az bir boşluk içermelidir; aksi hâlde veri satırı olarak doğrulanır.',
          },
          {
            title: 'Devam Listeleri dosyası',
            filename: 'AllAttendanceLists.csv',
            code: `CourseCode_01\n['Std_ID_001', 'Std_ID_002', 'Std_ID_003']\n\nCourseCode_02\n['Std_ID_002', 'Std_ID_003']`,
            note: 'Köşeli parantez içindeki öğrenci numaraları virgül, noktalı virgül veya boşlukla ayrılabilir ve birden fazla satıra yayılabilir.',
          },
        ],
        screenshots: [
          {
            slug: 'import',
            alt: 'Kabul edilmiş dört veri kartını ve düzenleme seçeneklerini gösteren Veri İçe Aktar ekranı',
            caption: 'Kabul edilen dosyalar, kayıt sayıları ve düzenleme seçenekleri.',
          },
        ],
      },
    },
  },
  {
    id: 'scheduling',
    copy: {
      en: {
        title: 'Generating a Schedule',
        body: 'Once all files are accepted, continue to Daily Sessions. Select the first and last dates on the calendar, choose sessions and click Generate Schedule. Select the same date twice for a single day. Weekends are included unless you exclude them.',
        bullets: [
          'If the solver needs more days or sessions, review its proposal. Change the range or session count and generate again. Configure missing session times in Settings first.',
          'Cancel any time: Click Cancel in the top progress banner to stop a long search safely without losing your imported files.',
          'No invalid results: If no valid timetable exists even at the maximum period limits, Exam Scheduler refuses to show a broken timetable and displays a structured Conflict Report on the Dashboard explaining which courses and rules prevented placement.',
        ],
        screenshots: [
          {
            slug: 'dashboard',
            alt: 'Dashboard displaying import readiness, period extension steps, and solver statistics',
            caption:
              'Dashboard summarizing accepted datasets, selected dates, solver timing, and quick exports.',
          },
        ],
      },
      tr: {
        title: 'Sınav Çizelgesi Oluşturma',
        body: 'Dosyalar kabul edilince Günlük Oturumlar’a geçin. Takvimde başlangıç ve bitiş tarihlerini seçin, günlük oturum sayısını belirleyin ve Çizelge Oluştur’a tıklayın. Tek gün için aynı tarihi iki kez seçin. Hafta sonları varsayılan olarak dahildir.',
        bullets: [
          'Ek gün veya oturum gerekirse öneriyi inceleyin. Tarihleri ya da oturum sayısını değiştirip yeniden oluşturun. Eksik oturum saatlerini önce Ayarlar’dan tanımlayın.',
          'İstediğiniz an iptal edin: Uzun süren bir aramayı içe aktarılan verilerinizi kaybetmeden durdurmak için üstteki ilerleme çubuğunda İptal Et’e tıklayın.',
          'Geçersiz çizelge gösterilmez: Üst sınırlara ulaşıldığında hâlâ geçerli bir çözüm yoksa uygulama hatalı bir program göstermez; bunun yerine Kontrol Paneli’nde hangi derslerin hangi kurallar nedeniyle yerleştirilemediğini açıklayan Çakışma Raporu sunar.',
        ],
        screenshots: [
          {
            slug: 'dashboard',
            alt: 'İçe aktarma durumunu, dönem genişletme adımlarını ve istatistikleri gösteren Kontrol Paneli',
            caption:
              'Kabul edilen veri kümeleri, seçilen tarihler, çözücü istatistikleri ve dışa aktarma menüsü.',
          },
        ],
      },
    },
  },
  {
    id: 'views',
    copy: {
      en: {
        title: 'Reading Result Views',
        body: 'After generating a timetable, inspect it from four complementary perspectives. Click any student ID, course code, or classroom name anywhere in the app to open the interactive Entity Detail Inspector with seat-numbered rosters and cross-navigation.',
        tables: [
          {
            caption: 'Overview of the four schedule views',
            headers: ['View', 'What it shows', 'Search, sort & filter tools'],
            rows: [
              [
                'Students',
                'Personal exam table, timing compliance checks, and a calendar showing only exam dates.',
                'Choose Show All Students or type part of an ID and select a suggestion with the arrow keys and Enter, or confirm a complete ID with Enter. Clear with ×. The printer icon prints the selected schedule. All-student export works without a selection.',
              ],
              [
                'Courses',
                'Complete list of scheduled courses with day, time slot, assigned classroom(s), and student count, plus seated student pills.',
                'Search by code, filter by prefix or choose Show All Courses. Select a code for its roster. Use × to clear the selection and filters.',
              ],
              [
                'Classrooms',
                'Classroom overview cards (seats & exam count) and a day × slot matrix showing occupancy (students / capacity) in every cell.',
                'Classroom selector dropdown, clickable room summary cards, and clickable exam cells opening the detail inspector.',
              ],
              [
                'Daily Sessions',
                'Full day × time slot matrix of all exams with occupied/available indicators and print-friendly layouts.',
                'Single-day or all-days filter, clickable exam cards for quick details, and Readable or Compact print modes.',
              ],
            ],
          },
        ],
        screenshots: [
          {
            slug: 'students',
            alt: 'Student Schedules screen with search, summary, exam table, and daily calendar',
            caption:
              'Students view: search any imported student (including students with zero exams) and verify daily limits.',
          },
          {
            slug: 'courses',
            alt: 'Course Schedule screen with selected course details, seated students, and sortable table',
            caption:
              'Courses view: inspect classroom occupancy and seated student lists, or search and sort all courses.',
          },
          {
            slug: 'classrooms',
            alt: 'Classroom Schedule screen with room overview cards and day by slot occupancy matrix',
            caption:
              'Classrooms view: compare room utilization and inspect exact student-to-capacity occupancy per slot.',
          },
          {
            slug: 'daily',
            alt: 'Daily Sessions showing the selected date and session times',
            caption:
              'Daily Sessions view: bird’s-eye timetable across all days with single-day filtering and print modes.',
          },
        ],
      },
      tr: {
        title: 'Sonuç Görünümlerini Okuma',
        body: 'Çizelge oluşturulduktan sonra programı dört farklı açıdan inceleyebilirsiniz. Uygulamanın herhangi bir yerinde bir öğrenci numarasına, ders koduna veya derslik adına tıklayarak sıra numaralı yoklama listelerini ve çapraz gezinmeyi içeren Detay Panelini açabilirsiniz.',
        tables: [
          {
            caption: 'Dört çizelge görünümünün özeti',
            headers: ['Görünüm', 'Ne gösterir?', 'Arama, sıralama ve filtreleme'],
            rows: [
              [
                'Öğrenciler',
                'Kişisel sınav tablosu, çakışma kontrolleri ve yalnızca sınav günlerini içeren takvim.',
                'Tüm Öğrencileri Getir düğmesini kullanın ya da numaranın bir bölümünü yazıp yön tuşları ve Enter ile seçin veya tam numarayı Enter ile onaylayın. × seçimi temizler. Yazıcı simgesi seçilen çizelgeyi yazdırır. Tüm öğrencileri seçim yapmadan aktarabilirsiniz.',
              ],
              [
                'Dersler',
                'Gün, oturum, atanan derslik(ler) ve öğrenci sayısıyla tüm dersler; seçili derste oturan öğrenciler.',
                'Ders kodunu arayın, ön ek seçin veya Tüm Dersleri Getir düğmesini kullanın. Öğrencileri görmek için ders kodunu seçin. × ile seçimi ve filtreleri temizleyin.',
              ],
              [
                'Derslikler',
                'Derslik özet kartları (kapasite ve sınav sayısı) ile her hücrede öğrenci / kapasite doluluğunu gösteren matris.',
                'Derslik açılır listesi, tıklanabilir derslik kartları ve detay panelini açan sınav hücreleri.',
              ],
              [
                'Günlük Oturumlar',
                'Tüm sınavların gün × oturum matrisi, dolu/uygun göstergeleri ve yazdırmaya uygun görünümler.',
                'Tek gün veya tüm günler filtresi, hızlı detay için tıklanabilir sınav kartları, Okunaklı/Kompakt yazdırma.',
              ],
            ],
          },
        ],
        screenshots: [
          {
            slug: 'students',
            alt: 'Arama, özet, sınav tablosu ve günlük takvim içeren Öğrenci Sınav Çizelgeleri ekranı',
            caption:
              'Öğrenciler görünümü: tüm öğrencileri (sınavı olmayanlar dâhil) arayın ve günlük kuralları doğrulayın.',
          },
          {
            slug: 'courses',
            alt: 'Ders ayrıntıları, sınava giren öğrenciler ve sıralanabilir tablo içeren Ders Sınav Çizelgesi',
            caption:
              'Dersler görünümü: derslik doluluğunu ve öğrenci listelerini inceleyin, tüm derslerde arama/sıralama yapın.',
          },
          {
            slug: 'classrooms',
            alt: 'Derslik kartları ve gün-oturum doluluk matrisini gösteren Derslik Sınav Çizelgesi',
            caption:
              'Derslikler görünümü: derslik kullanımını karşılaştırın ve her oturumdaki öğrenci/kapasite oranını görün.',
          },
          {
            slug: 'daily',
            alt: 'Tüm sınavları gün ve oturuma göre gösteren Günlük Oturum Tablosu',
            caption:
              'Günlük Oturumlar görünümü: tüm günlere genel bakış, gün filtresi ve yazdırma biçimleri.',
          },
        ],
      },
    },
  },
  {
    id: 'settings',
    copy: {
      en: {
        title: 'Settings',
        body: 'Open Settings from the sidebar (or Ctrl+,) to tailor scheduling priorities, exam period defaults, automatic extension bounds, branding headers, and export preferences. Changes are persisted locally and apply to subsequent runs and exports.',
        tables: [
          {
            caption: 'Settings sections, defaults, and units',
            headers: ['Section', 'Setting', 'Default', 'Unit / Options'],
            rows: [
              [
                'Algorithm & Priorities',
                'Preset profile & 5-level priority order',
                'Balanced',
                'Room Fit → Day Balance → Daily Room → Period Room → Chronological',
              ],
              [
                'Algorithm & Priorities',
                'Room strategy & course ordering',
                'Balanced / Conflict degree',
                'Balanced or Minimize Classrooms; Multi-room split On/Off',
              ],
              [
                'Exam Period & Extension',
                'Default exam days & slots per day',
                '5 days × 4 slots',
                'days, slots',
              ],
              [
                'Exam Period & Extension',
                'Automatic period extension bounds',
                'Up to 6 slots, 10 days',
                'slots, days (adds slots first, then days)',
              ],
              [
                'Exam Period & Extension',
                'Start date & slot time labels',
                'Empty / 09:00–18:30',
                'Weekend exclusion is optional',
              ],
              [
                'System & Export',
                'Solver timeout & table page size',
                '60 seconds / 25 rows',
                'seconds (5–300), rows per page',
              ],
              [
                'System & Export',
                'Default export format & CSV options',
                'Excel (.xlsx), comma, UTF-8 BOM',
                '.xlsx / .csv / .pdf; signature column On',
              ],
            ],
          },
        ],
        screenshots: [
          {
            slug: 'settings',
            alt: 'Settings screen with section tabs, algorithm presets, priority list, and footer save bar',
            caption:
              'Settings page separating section navigation at the top from the Save and Reset footer bar.',
          },
        ],
      },
      tr: {
        title: 'Ayarlar',
        body: 'Planlama önceliklerini, varsayılan sınav dönemini, otomatik genişletme sınırlarını, kurum başlıklarını ve dışa aktarma seçeneklerini özelleştirmek için yan menüden Ayarlar’ı (veya Ctrl+,) açın. Kaydedilen ayarlar yerel olarak saklanır ve sonraki işlemlerde geçerli olur.',
        tables: [
          {
            caption: 'Ayar bölümleri, varsayılanlar ve birimler',
            headers: ['Bölüm', 'Ayar', 'Varsayılan', 'Birim / Seçenekler'],
            rows: [
              [
                'Algoritma ve Öncelikler',
                'Hazır profil ve 5 kademeli öncelik sırası',
                'Dengeli Dağıtım',
                'Kapasite Uyumu → Gün Dengesi → Gün İçi Derslik → Dönem Derslik → Sıra',
              ],
              [
                'Algoritma ve Öncelikler',
                'Derslik stratejisi ve ders sıralaması',
                'Dengeli / Çakışma derecesi',
                'Dengeli veya Minimum Derslik; Çoklu derslik bölünmesi Açık/Kapalı',
              ],
              [
                'Sınav Dönemi ve Genişletme',
                'Varsayılan gün ve günlük oturum',
                '5 gün × 4 oturum',
                'gün, oturum',
              ],
              [
                'Sınav Dönemi ve Genişletme',
                'Otomatik dönem genişletme sınırları',
                'En fazla 6 oturum, 10 gün',
                'oturum, gün (önce oturum, sonra gün ekler)',
              ],
              [
                'Sınav Dönemi ve Genişletme',
                'Başlangıç tarihi ve oturum saatleri',
                'Boş / 09:00–18:30',
                'Hafta sonları isteğe bağlı olarak atlanır',
              ],
              [
                'Sistem ve Dışa Aktarma',
                'Çözücü zaman aşımı ve sayfalama',
                '60 saniye / 25 satır',
                'saniye (5–300), sayfa başına satır',
              ],
              [
                'Sistem ve Dışa Aktarma',
                'Varsayılan biçim ve CSV seçenekleri',
                'Excel (.xlsx), virgül, UTF-8 BOM',
                '.xlsx / .csv / .pdf; imza sütunu Açık',
              ],
            ],
          },
        ],
        screenshots: [
          {
            slug: 'settings',
            alt: 'Bölüm sekmeleri, algoritma profilleri, öncelik listesi ve kaydetme çubuğunu gösteren Ayarlar ekranı',
            caption:
              'Üstteki bölüm sekmelerini alttaki Kaydet ve Sıfırla eylem çubuğundan ayıran Ayarlar sayfası.',
          },
        ],
      },
    },
  },
  {
    id: 'exporting',
    copy: {
      en: {
        title: 'Exporting Schedules',
        body: 'Export buttons are available on the Dashboard, on every schedule view, and inside the Entity Detail Inspector. Every export respects your configured institution name, exam term title, calendar dates, language, and formatting options in Settings.',
        tables: [
          {
            caption: 'Supported export formats and scopes',
            headers: ['Format', 'Best used for', 'Available scopes'],
            rows: [
              [
                'Excel Workbook (.xlsx)',
                'Multi-sheet administrative packages with styled headers and auto-sized columns.',
                'Full schedule, Courses, Single course, Classrooms, Single classroom, Students, Single student, Daily matrix, Attendance rosters.',
              ],
              [
                'CSV (.csv)',
                'Importing into university portals or spreadsheet automation (supports comma or semicolon delimiter and UTF-8 BOM).',
                'Single file for single-table scopes; folder of CSV files for multi-table packages.',
              ],
              [
                'PDF Report (.pdf)',
                'Print-ready official timetables, day × slot matrices, and proctor sign-in sheets with optional signature column.',
                'Full schedule, Courses, Single course, Classrooms, Single classroom, Students, Single student, Daily matrix, Attendance rosters.',
              ],
            ],
          },
        ],
      },
      tr: {
        title: 'Çizelgeleri Dışa Aktarma',
        body: 'Dışa Aktar menülerine Kontrol Paneli’nden, tüm çizelge görünümlerinden ve Varlık Detay Paneli’nden ulaşabilirsiniz. Tüm çıktılar Ayarlar’da tanımlanan kurum adı, sınav dönemi başlığı, takvim tarihleri, arayüz dili ve biçimlendirme tercihlerini otomatik uygular.',
        tables: [
          {
            caption: 'Desteklenen dışa aktarma biçimleri ve kapsamlar',
            headers: ['Biçim', 'En uygun kullanım', 'Desteklenen kapsamlar'],
            rows: [
              [
                'Excel Çalışma Kitabı (.xlsx)',
                'Biçimlendirilmiş başlıklar ve otomatik sütun genişlikleriyle çok sayfalı yönetim paketleri.',
                'Tam çizelge, Dersler, Tek ders, Derslikler, Tek derslik, Öğrenciler, Tek öğrenci, Günlük matris, Yoklama listeleri.',
              ],
              [
                'CSV (.csv)',
                'Üniversite portallarına aktarım veya tablo otomasyonu (virgül/noktalı virgül ayırıcı ve UTF-8 BOM destekler).',
                'Tek tablolu kapsamlar için tek dosya; çok tablolu paketler için klasör halinde CSV dosyaları.',
              ],
              [
                'PDF Raporu (.pdf)',
                'Yazdırmaya hazır resmî çizelgeler, gün × oturum matrisleri ve isteğe bağlı imza sütunlu gözetmen yoklama listeleri.',
                'Tam çizelge, Dersler, Tek ders, Derslikler, Tek derslik, Öğrenciler, Tek öğrenci, Günlük matris, Yoklama listeleri.',
              ],
            ],
          },
        ],
      },
    },
  },
  {
    id: 'rules',
    copy: {
      en: {
        title: 'Rules and Terms (Glossary)',
        body: 'Exam Scheduler enforces strict fairness and feasibility rules on every timetable before showing it. Soft goals optimize day and room balance within valid placements. Project specification references are shown in muted text for documentation lookup only.',
        glossary: [
          {
            term: 'At most 2 exams per day',
            description:
              'No student is ever scheduled for more than two exams on the same calendar day. This rule is mandatory and is never relaxed.',
            referenceCode: 'SR-01',
          },
          {
            term: 'No back-to-back exams',
            description:
              'A student never takes exams in consecutive time slots on the same day—there is always at least one free slot in between. Checked by slot index; the last slot of one day and the first slot of the next day are not consecutive.',
            referenceCode: 'SR-02',
          },
          {
            term: 'Classroom capacity',
            description:
              'The number of students seated in any classroom during an exam never exceeds that classroom’s seat count.',
            referenceCode: 'SR-03',
          },
          {
            term: 'No overlapping student exams',
            description:
              'A student is never assigned to two different exams in the same time slot.',
            referenceCode: 'SR-04',
          },
          {
            term: 'No overlapping classroom exams',
            description: 'A single classroom never hosts more than one exam in the same time slot.',
            referenceCode: 'SR-05',
          },
          {
            term: 'Room splitting (multi-classroom courses)',
            description:
              'When a course has more students than any single classroom can hold, the scheduler splits the exam across the fewest possible classrooms in the same time slot, seating each part within its room’s capacity.',
            referenceCode: 'D-04',
          },
          {
            term: 'Balanced days & balanced rooms',
            description:
              'Among valid placements, the scheduler prefers the smallest single classroom that fits, spreads exams evenly across days, and distributes load fairly across equally fitting classrooms.',
            referenceCode: 'SR-06 / SR-07 / D-10',
          },
          {
            term: 'Valid schedule guarantee & Conflict Report',
            description:
              'Every generated schedule is audited before display. If no valid timetable exists, the app never shows an invalid one—instead it reports the blocked courses, affected students, and blocking rules.',
            referenceCode: 'SR-08',
          },
          {
            term: 'Automatic period extension',
            description:
              'The solver can propose extra days or sessions within the configured limits. Confirm changes by adjusting the calendar and generating again.',
            referenceCode: 'D-01 / D-03',
          },
          {
            term: 'Slot times & extra slots',
            description:
              'Default daily sessions are 09:00–11:00, 11:30–13:30, 14:00–16:00, and 16:30–18:30. Set clock times for additional sessions in Settings before generating the schedule.',
            referenceCode: 'D-02',
          },
        ],
      },
      tr: {
        title: 'Kurallar ve Terimler (Sözlük)',
        body: 'Exam Scheduler, herhangi bir çizelgeyi göstermeden önce tüm zorunlu adalet ve kapasite kurallarını denetler. Esnek hedefler ise geçerli yerleşimler arasında gün ve derslik dengesini iyileştirir. Proje teknik kodları yalnızca belge başvurusu için soluk olarak belirtilmiştir.',
        glossary: [
          {
            term: 'Günde en fazla 2 sınav',
            description:
              'Hiçbir öğrenciye aynı gün içinde ikiden fazla sınav atanmaz. Bu kural zorunludur ve hiçbir zaman esnetilmez.',
            referenceCode: 'SR-01',
          },
          {
            term: 'Ardışık oturum yasağı',
            description:
              'Bir öğrencinin aynı gün peş peşe iki oturumda sınavı olamaz; iki sınav arasında en az bir boş oturum bulunur. Kural oturum sırasına göre işler; bir günün son oturumu ile ertesi günün ilk oturumu ardışık sayılmaz.',
            referenceCode: 'SR-02',
          },
          {
            term: 'Derslik kapasitesi',
            description:
              'Bir dersliğe yerleştirilen öğrenci sayısı hiçbir zaman o dersliğin koltuk kapasitesini aşamaz.',
            referenceCode: 'SR-03',
          },
          {
            term: 'Öğrenci çakışma yasağı',
            description: 'Bir öğrenci aynı oturumda birden fazla sınava atanamaz.',
            referenceCode: 'SR-04',
          },
          {
            term: 'Derslik çakışma yasağı',
            description: 'Bir derslikte aynı oturumda birden fazla sınav yapılamaz.',
            referenceCode: 'SR-05',
          },
          {
            term: 'Derslik bölünmesi (çoklu derslikli sınavlar)',
            description:
              'Bir dersin öğrenci sayısı tek bir dersliğe sığmadığında, sınav aynı oturumda mümkün olan en az sayıda dersliğe bölünür ve her grup kendi dersliğinin kapasitesi içinde kalır.',
            referenceCode: 'D-04',
          },
          {
            term: 'Dengeli günler ve dengeli derslikler',
            description:
              'Geçerli yerleşimler arasında önce derse tam uyan en küçük derslik seçilir, ardından sınavlar günlere ve eşit kapasiteli dersliklere dengeli dağıtılır.',
            referenceCode: 'SR-06 / SR-07 / D-10',
          },
          {
            term: 'Geçerli çizelge güvencesi ve Çakışma Raporu',
            description:
              'Üretilen her çizelge gösterilmeden önce doğrulanır. Geçerli bir çizelge bulunamazsa hatalı bir sonuç asla gösterilmez; engellenen dersleri ve kuralları gösteren Çakışma Raporu sunulur.',
            referenceCode: 'SR-08',
          },
          {
            term: 'Otomatik dönem genişletme',
            description:
              'Motor belirlenen sınırlar içinde ek gün veya oturum önerebilir. Takvimi düzenleyip yeniden oluşturarak değişikliği onaylayın.',
            referenceCode: 'D-01 / D-03',
          },
          {
            term: 'Oturum saatleri ve ek oturumlar',
            description:
              'Varsayılan günlük oturumlar 09:00–11:00, 11:30–13:30, 14:00–16:00 ve 16:30–18:30 saatlerindedir. Çizelgeyi oluşturmadan önce ek oturumların saatlerini Ayarlar’dan belirleyin.',
            referenceCode: 'D-02',
          },
        ],
      },
    },
  },
  {
    id: 'troubleshooting',
    copy: {
      en: {
        title: 'Troubleshooting',
        body: 'Every error message shown by Exam Scheduler explains what went wrong and keeps your remaining data intact. Use the table below to resolve common import, scheduling, and export issues.',
        tables: [
          {
            caption: 'Common error messages and how to fix them',
            headers: ['Error or status message', 'What it means', 'What to do'],
            rows: [
              [
                'Unsupported file type',
                'The selected file is not a .csv or .txt file (for example .xlsx or .pdf).',
                'Save or export the spreadsheet as UTF-8 CSV (.csv) and import it again.',
              ],
              [
                'The file is not UTF-8 text',
                'The file uses a legacy encoding such as ANSI/Windows-1254.',
                'Re-save the file using UTF-8 encoding in Excel or Notepad and replace it on its card.',
              ],
              [
                'This looks like the [X] file, not the [Y] file',
                'A valid dataset was dropped onto the wrong category card.',
                'Remove the file and drop it onto the matching category card.',
              ],
              [
                'Capacity of [Room] must be a positive integer',
                'A classroom row has a missing, zero, negative, or non-numeric capacity (or a heading line lacked a space).',
                'Fix the indicated line number so it reads RoomName;40, and make sure the heading line contains a space.',
              ],
              [
                'Student ID(s) / course code(s) not in the Students/Courses file',
                'An attendance list references an ID that was not imported in Students or Courses.',
                'Add the missing ID in the Post-Import Data Editor or fix the CSV file and re-import.',
              ],
              [
                'No valid schedule could be generated',
                'No placement satisfied all mandatory rules within the period and extension limits.',
                'Open the Conflict Report on the Dashboard, then increase max days/slots in Settings or add classroom capacity in the Data Editor.',
              ],
              [
                'Scheduling exceeded the time limit',
                'The search reached the configured timeout before completing.',
                'Increase Scheduler Timeout in Settings (up to 300 seconds) or allow more exam days/slots.',
              ],
              [
                'A scheduling run is already in progress',
                'You tried to start a second scheduling run while one is active.',
                'Wait for the current run to finish or click Cancel in the top progress banner.',
              ],
            ],
          },
        ],
      },
      tr: {
        title: 'Sorun Giderme',
        body: 'Exam Scheduler tarafından gösterilen her hata mesajı sorunun nedenini açıklar ve diğer verilerinizi korur. Yaygın içe aktarma, planlama ve dışa aktarma sorunlarını çözmek için aşağıdaki tabloyu kullanın.',
        tables: [
          {
            caption: 'Yaygın hata mesajları ve çözümleri',
            headers: ['Hata veya durum mesajı', 'Ne anlama gelir?', 'Ne yapmalısınız?'],
            rows: [
              [
                'Desteklenmeyen dosya türü',
                'Seçilen dosya .csv veya .txt uzantılı değildir (ör. .xlsx veya .pdf).',
                'Dosyayı UTF-8 CSV (.csv) biçiminde kaydedip yeniden içe aktarın.',
              ],
              [
                'Dosya UTF-8 metin biçiminde değil',
                'Dosya ANSI/Windows-1254 gibi eski bir karakter kodlaması kullanmaktadır.',
                'Dosyayı Excel veya Not Defteri’nde UTF-8 olarak kaydedip kart üzerinde değiştirin.',
              ],
              [
                'Bu dosya başka bir kategori dosyasına benziyor',
                'Geçerli bir veri dosyası yanlış kategori kartına bırakılmıştır.',
                'Dosyayı kaldırın ve doğru kategori kartına yükleyin.',
              ],
              [
                'Derslik kapasitesi pozitif bir tam sayı olmalıdır',
                'Belirtilen satırda kapasite eksik, sıfır, negatif veya metindir (ya da başlık satırında boşluk yoktur).',
                'Belirtilen satırı Derslik_01;40 biçiminde düzeltin ve başlık satırında boşluk bulunduğundan emin olun.',
              ],
              [
                'Devam listesindeki öğrenci/ders kodu bulunamadı',
                'Devam listesi, Öğrenciler veya Dersler dosyasında yer almayan bir koda başvurmaktadır.',
                'Eksik kaydı Veri Düzenleyici’den ekleyin veya CSV dosyasını düzeltip yeniden içe aktarın.',
              ],
              [
                'Geçerli bir çizelge oluşturulamadı',
                'Belirlenen dönem ve genişletme sınırları içinde tüm zorunlu kuralları sağlayan yerleşim bulunamadı.',
                'Kontrol Paneli’ndeki Çakışma Raporu’nu inceleyin; Ayarlar’dan izin verilen gün/oturumu artırın veya Veri Düzenleyici’den derslik kapasitesi ekleyin.',
              ],
              [
                'Sınav planlama zaman aşımı süresini aştı',
                'Arama, tanımlanan zaman aşımı süresi içinde tamamlanamadı.',
                'Ayarlar’dan Çözücü Zaman Aşımı süresini (300 saniyeye kadar) veya izin verilen sınav gününü artırın.',
              ],
              [
                'Zaten devam eden bir sınav planlama işlemi var',
                'Aktif bir planlama sürerken ikinci bir işlem başlatılmak istendi.',
                'Mevcut işlemin bitmesini bekleyin veya üstteki ilerleme çubuğundan İptal Et’e tıklayın.',
              ],
            ],
          },
        ],
      },
    },
  },
  {
    id: 'faq',
    copy: {
      en: {
        title: 'Frequently Asked Questions',
        body: 'Answers to the most common questions from Student Affairs staff:',
        faqs: [
          {
            question: 'Why did the app report "No valid schedule could be generated"?',
            answer:
              'When no placement satisfies all mandatory rules within the configured period and automatic extension limits, the app refuses to display an invalid schedule and creates a Conflict Report on the Dashboard naming the blocked courses and blocking rules. Increase max exam days/slots in Settings, enable automatic extension, or add classroom capacity in the Data Editor.',
          },
          {
            question: 'Why was my input file rejected during import?',
            answer:
              'Inspect the file name, line number, and message shown on the rejected card. Common causes are an unsupported extension (use .csv or .txt), a classrooms heading line without a space, a non-positive capacity value, or an attendance list referencing an unknown student ID or course code.',
          },
          {
            question: 'Why does the scheduler propose more days or sessions?',
            answer:
              'The proposed period satisfies the constraints. Adjust the dates or session count and generate again to confirm it.',
          },
          {
            question: 'I searched for a student and it says "No exams scheduled for this student."',
            answer:
              'Every student from the Students file is searchable even if they are not enrolled in any course in the Attendance Lists file. Use the Post-Import Data Editor on Import Data to inspect or add enrollments for that student.',
          },
          {
            question:
              'Can I edit students, courses, or capacities without editing CSV files externally?',
            answer:
              'Yes. Click Edit Data on any accepted card (or Edit Imported Data on Import Data) to add, rename, delete, or update enrollments in memory with automatic consistency checks, and click Export Edited CSVs to save updated files.',
          },
          {
            question: 'How do I export a classroom sign-in sheet or a single student’s timetable?',
            answer:
              'Open Classrooms or Students—or click any entity to open the Entity Detail Inspector—and use the Export menu to choose Excel (.xlsx), CSV, or PDF. Toggle the blank signature column, CSV delimiter, UTF-8 BOM, and institution header in Settings.',
          },
          {
            question: 'What happens when a course has more students than our largest classroom?',
            answer:
              'When multi-classroom splitting is enabled in Settings (on by default), the scheduler automatically splits the course across the fewest classrooms needed in the same time slot so every student fits without exceeding any room’s capacity.',
          },
          {
            question: 'How are dates assigned?',
            answer:
              'Daily Sessions uses your selected dates for every view, printout and export. Skip weekends excludes Saturdays and Sundays.',
          },
          {
            question: 'Why do Turkish characters look garbled when I open a CSV file in Excel?',
            answer:
              'Open Settings > System & Export, make sure "Include UTF-8 BOM in CSV files" is checked, and select Semicolon (;) as the CSV Column Delimiter for Turkish/European Excel.',
          },
          {
            question: 'Does Exam Scheduler require an internet connection or upload student data?',
            answer:
              'No. All parsing, scheduling, settings persistence, Help documentation, and exports run 100% locally on your computer. No student or exam data ever leaves your machine.',
          },
        ],
      },
      tr: {
        title: 'Sık Sorulan Sorular',
        body: 'Öğrenci İşleri ekipleri tarafından en sık sorulan sorular ve yanıtları:',
        faqs: [
          {
            question: 'Neden "Geçerli bir çizelge oluşturulamadı" uyarısı alıyorum?',
            answer:
              'Belirlenen sınav dönemi ve otomatik genişletme sınırları içinde zorunlu kuralları sağlayan bir yerleşim bulunamazsa uygulama hatalı çizelge göstermez ve Kontrol Paneli’nde engellenen dersleri ve kuralları gösteren bir Çakışma Raporu sunar. Ayarlar’dan izin verilen gün/oturum sınırlarını artırabilir, genişletmeyi açabilir veya Veri Düzenleyici ile derslik kapasitesi ekleyebilirsiniz.',
          },
          {
            question: 'Yüklediğim veri dosyası neden reddedildi?',
            answer:
              'Reddedilen kartta belirtilen dosya adını, satır numarasını ve açıklamayı inceleyin. En yaygın nedenler desteklenmeyen dosya uzantısı (.csv veya .txt kullanın), derslikler başlık satırında boşluk olmaması, pozitif tam sayı olmayan kapasite değeri veya devam listesinde bilinmeyen bir öğrenci/ders kodunun geçmesidir.',
          },
          {
            question: 'Seçtiğimden daha fazla gün veya oturum neden önerildi?',
            answer:
              'Önerilen dönem kısıtları karşılar. Onaylamak için tarihleri veya oturum sayısını değiştirip yeniden oluşturun.',
          },
          {
            question: 'Bir öğrenciyi arattım ama "Bu öğrenci için planlanmış sınav yok" diyor.',
            answer:
              'Öğrenciler dosyasındaki tüm öğrenciler herhangi bir derse kayıtlı olmasalar bile aranabilir. Öğrencinin kayıtlarını kontrol etmek veya ders eklemek için Veri İçe Aktar ekranındaki Veri Düzenleyici’yi kullanabilirsiniz.',
          },
          {
            question:
              'CSV dosyalarını dışarıda düzenlemeden uygulama içinde değişiklik yapabilir miyim?',
            answer:
              'Evet. Kabul edilmiş herhangi bir kartta Verileri Düzenle butonuna tıklayarak öğrenci, ders, derslik kapasitesi ve kayıt listelerini doğrudan güncelleyebilir ve Düzenlenmiş CSV’leri Kaydet ile tekrar dışa aktarabilirsiniz.',
          },
          {
            question:
              'Derslik bazlı imza/yoklama listesini veya tek öğrencinin programını nasıl dışa aktarırım?',
            answer:
              'Derslikler veya Öğrenciler sayfasından ya da herhangi bir varlığa tıklayarak açılan Detay Paneli’nden Dışa Aktar menüsünü kullanarak Excel (.xlsx), CSV veya PDF çıktısı alabilirsiniz. İmza sütunu, CSV ayıracı, UTF-8 BOM ve kurum başlığı Ayarlar ekranından özelleştirilebilir.',
          },
          {
            question: 'Bir dersin öğrenci sayısı en büyük dersliğimizden fazlaysa ne olur?',
            answer:
              'Ayarlar’da çoklu derslik bölünmesi açıkken (varsayılan olarak açıktır) çözücü dersi aynı oturumda mümkün olan en az sayıda dersliğe otomatik böler ve hiçbir dersliğin kapasitesi aşılmaz.',
          },
          {
            question: 'Sınav tarihleri nasıl belirlenir?',
            answer:
              'Günlük Oturumlar’da seçilen tarihler tüm ekranlarda ve çıktılarda kullanılır. Hafta sonlarını atla seçeneği cumartesi ve pazarı hariç tutar.',
          },
          {
            question: 'CSV dosyasını Excel’de açtığımda Türkçe karakterler neden bozuk görünüyor?',
            answer:
              'Ayarlar > Sistem ve Dışa Aktarma sekmesinde "CSV dosyalarına UTF-8 BOM ekle" seçeneğinin işaretli olduğundan emin olun ve Türkçe Excel için CSV Sütun Ayırıcısı olarak Noktalı Virgül (;) seçin.',
          },
          {
            question:
              'Exam Scheduler internet bağlantısı gerektirir mi veya verileri dışarıya gönderir mi?',
            answer:
              'Hayır. Tüm dosya okuma, sınav planlama, ayar saklama, Yardım kılavuzu ve dışa aktarma işlemleri tamamen bilgisayarınızda çevrimdışı çalışır; hiçbir veri dışarıya gönderilmez.',
          },
        ],
      },
    },
  },
  {
    id: 'about',
    copy: {
      en: {
        title: 'About & Keyboard Shortcuts',
        body: 'Exam Scheduler is developed by SE302 Section 1, Team 11 at İzmir University of Economics (2026–2027 Fall). Use the sidebar or keyboard shortcuts below to move quickly through the desktop app.',
        tables: [
          {
            caption: 'Keyboard shortcuts',
            headers: ['Shortcut', 'Action'],
            rows: [
              ['Ctrl + O (Cmd + O on macOS)', 'Open Import Data'],
              ['Ctrl + , (Cmd + , on macOS)', 'Open Settings'],
              ['Ctrl + F1 (Cmd + F1 on macOS)', 'About Exam Scheduler'],
              ['F1', 'Open this offline User Guide'],
              ['Esc', 'Close any open dialog, detail inspector, or menu'],
              [
                'Left / Right Arrow (in tabs)',
                'Switch between sections in Settings or Data Editor',
              ],
              ['Tab / Shift + Tab', 'Navigate interactive controls with visible focus rings'],
            ],
          },
        ],
        bullets: [
          'Product: Exam Scheduler — Automated University Examination Scheduling System.',
          'Team: Demir Cücü, Mehmet Çağan Karataş, Çağrı Taşöz, Alp Salın, Kutluay Aydın, Utku Durmaz.',
          'Offline operation: All documentation, sample icons, and scheduling algorithms are bundled directly inside the desktop application.',
        ],
      },
      tr: {
        title: 'Hakkında ve Klavye Kısayolları',
        body: 'Exam Scheduler, İzmir Ekonomi Üniversitesi SE302 Bölüm 1, Takım 11 (2026–2027 Güz) tarafından geliştirilmiştir. Masaüstü uygulamasında hızlı gezinmek için yan menüyü veya aşağıdaki kısayolları kullanabilirsiniz.',
        tables: [
          {
            caption: 'Klavye kısayolları',
            headers: ['Kısayol', 'İşlev'],
            rows: [
              ['Ctrl + O (macOS’ta Cmd + O)', 'Veri İçe Aktar ekranını aç'],
              ['Ctrl + , (macOS’ta Cmd + ,)', 'Ayarlar ekranını aç'],
              ['Ctrl + F1 (macOS’ta Cmd + F1)', 'Hakkında penceresini aç'],
              ['F1', 'Bu çevrimdışı Kullanım Kılavuzunu aç'],
              ['Esc', 'Açık iletişim kutusunu, detay panelini veya menüyü kapat'],
              ['Sol / Sağ Ok (sekmelerde)', 'Ayarlar veya Veri Düzenleyici sekmeleri arasında geç'],
              ['Tab / Shift + Tab', 'Görünür odak çerçevesiyle tüm kontroller arasında gezin'],
            ],
          },
        ],
        bullets: [
          'Ürün: Exam Scheduler — Otomatik Üniversite Sınav Planlama Sistemi.',
          'Ekip: Demir Cücü, Mehmet Çağan Karataş, Çağrı Taşöz, Alp Salın, Kutluay Aydın, Utku Durmaz.',
          'Çevrimdışı çalışma: Tüm yardım içeriği, ekran görüntüleri ve planlama algoritmaları uygulamanın içine gömülüdür.',
        ],
      },
    },
  },
]
