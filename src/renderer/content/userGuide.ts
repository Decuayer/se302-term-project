import type { Language } from './messages'

export interface GuideFaqItem {
  question: string
  answer: string
}

export interface GuideSection {
  id: string
  copy: Record<
    Language,
    {
      title: string
      body: string
      bullets?: string[]
      faqs?: GuideFaqItem[]
    }
  >
}

export const USER_GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'getting-started',
    copy: {
      en: {
        title: 'Getting Started',
        body: 'Select Get Started on Home to step through the four required datasets in order, or open Import Data directly from the sidebar. Use Back to revisit any earlier step. The application works completely offline on Windows with no external database or runtime required.',
      },
      tr: {
        title: 'Başlangıç',
        body: 'Gerekli dört veri dosyasını sırayla yüklemek için Ana Sayfa’da Başlayalım’ı seçin veya yan menüden doğrudan Veri İçe Aktar ekranına geçin. Önceki adımlara Geri ile dönebilirsiniz. Uygulama tamamen çevrimdışı çalışır ve harici bir veritabanı veya kurulum gerektirmez.',
      },
    },
  },
  {
    id: 'input-files',
    copy: {
      en: {
        title: 'Preparing Input Files',
        body: 'Prepare four UTF-8 CSV (or .txt) files matching SRS Section 5. Every file starts with a heading line. For classrooms, the heading line must contain at least one space (for example "ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM") so it is recognized as a header rather than a data row.',
        bullets: [
          'Students (AllStudents.csv): A heading line followed by one student ID per line (e.g. Std_ID_001).',
          'Courses (AllCourses.csv): A heading line followed by one course code per line (e.g. CourseCode_01).',
          'Classrooms (AllClassroomsAndTheirCapacities.csv): A heading line containing a space, followed by room;capacity rows with a positive integer capacity (e.g. Classroom_01;40).',
          "Attendance Lists (AllAttendanceLists.csv): Blocks of a course code line followed by a bracketed student ID list separated by commas, semicolons, or spaces (e.g. ['Std_ID_001', 'Std_ID_002']), separated by blank lines.",
        ],
      },
      tr: {
        title: 'Veri Dosyalarını Hazırlama',
        body: 'SRS Bölüm 5 biçimine uygun dört UTF-8 CSV (veya .txt) dosyası hazırlayın. Her dosya bir başlık satırıyla başlar. Sınıflar dosyasında başlık satırı en az bir boşluk içermelidir (ör. "ALL OF THE CLASSROOMS; AND THEIR CAPACITIES IN THE SYSTEM"); aksi hâlde veri satırı olarak değerlendirilip hatalı bildirilir.',
        bullets: [
          'Öğrenciler (AllStudents.csv): Bir başlık satırı ve ardından her satırda bir öğrenci numarası (ör. Std_ID_001).',
          'Dersler (AllCourses.csv): Bir başlık satırı ve ardından her satırda bir ders kodu (ör. CourseCode_01).',
          'Sınıflar (AllClassroomsAndTheirCapacities.csv): İçinde boşluk bulunan bir başlık satırı ve ardından pozitif tam sayı kapasiteli sınıf;kapasite satırları (ör. Classroom_01;40).',
          "Devam Listeleri (AllAttendanceLists.csv): Bir satırda ders kodu, sonraki satırda virgül, noktalı virgül veya boşlukla ayrılmış köşeli parantezli öğrenci listesi (ör. ['Std_ID_001', 'Std_ID_002']) ve bloklar arasında boş satır.",
        ],
      },
    },
  },
  {
    id: 'importing',
    copy: {
      en: {
        title: 'Importing, Replacing and Editing Data',
        body: 'On Import Data, click Choose file or drag and drop each CSV file onto its category card. Cross-file checks run automatically after every change. Once data is imported (or even from scratch), click Edit Data or Edit Imported Data to add, rename, or remove students, courses, classroom capacities, and enrollments directly inside the app, and save edited datasets back to CSV files.',
      },
      tr: {
        title: 'Dosyaları İçe Aktarma, Değiştirme ve Düzenleme',
        body: 'Veri İçe Aktar sayfasında Dosya Seç’e tıklayın veya her CSV dosyasını ilgili kategori kartına sürükleyip bırakın. Her değişiklikte çapraz dosya kontrolleri otomatik çalışır. Dosyaları yükledikten sonra (veya sıfırdan) Verileri Düzenle butonuna tıklayarak öğrenci, ders, sınıf kapasitesi ve kayıt listelerini doğrudan uygulama içinde düzenleyebilir ve düzenlenmiş verileri CSV olarak dışa aktarabilirsiniz.',
      },
    },
  },
  {
    id: 'settings',
    copy: {
      en: {
        title: 'Algorithm and System Settings',
        body: 'Open Settings from the sidebar (or File > Settings… / Ctrl+,) to customize the scheduling algorithm and application defaults. You can choose a preset profile or reorder the 5 lexicographic optimization criteria (Room Capacity Fit, Daily Load Balance, Chronological Order, Per-Day Room Balance, Overall Room Balance), configure course/room/slot strategies, edit slot time labels, map an optional exam start date, set relaxation limits and solver timeout, and configure institution/term headers and CSV/Excel/PDF export defaults.',
      },
      tr: {
        title: 'Algoritma ve Sistem Ayarları',
        body: 'Planlama algoritmasını ve sistem tercihlerini özelleştirmek için yan menüden Ayarlar’ı (veya File > Settings… / Ctrl+,) açın. Hazır algoritma profillerinden birini seçebilir veya 5 sözlükbilimsel (lexicographic) öncelik kriterini sıralayabilir, ders/sınıf/oturum stratejilerini ayarlayabilir, oturum saat etiketlerini düzenleyebilir, isteğe bağlı sınav başlangıç tarihi tanımlayabilir, esnetme sınırlarını, zaman aşımını ve kurum/dönem dışa aktarma başlıklarını yapılandırabilirsiniz.',
      },
    },
  },
  {
    id: 'scheduling',
    copy: {
      en: {
        title: 'Generating a Schedule',
        body: 'Once all four datasets are accepted, select the exam days and slots per day on Import Data and click Generate Schedule. Scheduling runs in a background worker thread so the interface stays responsive and can be cancelled at any time. The Dashboard shows timing statistics, any automatic period adjustments, or a structured conflict report if no valid timetable exists.',
      },
      tr: {
        title: 'Sınav Çizelgesi Oluşturma',
        body: 'Dört veri kümesi de kabul edildiğinde Veri İçe Aktar ekranında sınav günü ve günlük oturum sayısını seçip Çizelge Oluştur’a tıklayın. Planlama arka plan iş parçacığında çalışır; arayüz donmaz ve işlem istediğiniz an iptal edilebilir. Kontrol Paneli süre/istatistik bilgilerini, uygulanan dönem genişletmelerini veya geçerli çizelge bulunamazsa çakışma raporunu gösterir.',
      },
    },
  },
  {
    id: 'rules',
    copy: {
      en: {
        title: 'Scheduling Rules',
        body: 'Every generated schedule is audited against all mandatory rules before being shown (SR-08). Mandatory rules are never relaxed:',
        bullets: [
          'SR-01: A student has at most two exams on the same day.',
          'SR-02: A student never has exams in consecutive slots on the same day (measured by slot index).',
          'SR-03: No exam exceeds the capacity of its assigned classroom; oversized courses split across multiple rooms in the same slot when enabled (D-04).',
          'SR-04: A student never has two exams in the same time slot.',
          'SR-05: A classroom never hosts more than one exam in the same time slot.',
          'SR-06 & SR-07 (Soft): Spread exams evenly across days and classrooms according to your configured lexicographic priority order.',
        ],
      },
      tr: {
        title: 'Sınav Planlama Kuralları',
        body: 'Üretilen her çizelge gösterilmeden önce tüm zorunlu kurallara göre denetlenir (SR-08). Zorunlu kurallar asla esnetilmez:',
        bullets: [
          'SR-01: Bir öğrenciye aynı gün en fazla iki sınav atanabilir.',
          'SR-02: Bir öğrenciye aynı gün ardışık oturumlarda sınav atanamaz (oturum indeksine göre).',
          'SR-03: Hiçbir sınav atandığı sınıfın kapasitesini aşamaz; tek sınıfa sığmayan dersler çoklu sınıf bölünmesi açıksa aynı oturumda birden fazla sınıfa bölünür (D-04).',
          'SR-04: Bir öğrenci aynı oturumda iki sınava giremez.',
          'SR-05: Bir sınıf aynı oturumda birden fazla sınava ev sahipliği yapamaz.',
          'SR-06 & SR-07 (Esnek): Sınavlar, Ayarlar’da belirlenen sözlükbilimsel öncelik sırasına göre günlere ve sınıflara dengeli dağıtılır.',
        ],
      },
    },
  },
  {
    id: 'views',
    copy: {
      en: {
        title: 'Reading Results and Entity Details',
        body: 'Inspect the timetable from four perspectives: Students (personal schedule and rule checks), Courses (searchable/sortable table and seated student pills), Classrooms (room timetable with real student/capacity occupancy), and Daily Slots (full day × slot matrix). Click any student, course, or classroom anywhere in the app to open the interactive Entity Detail Drawer with seat-numbered rosters and one-click cross-navigation.',
      },
      tr: {
        title: 'Sonuçları Okuma ve Varlık Detayları',
        body: 'Çizelgeyi dört farklı görünümden inceleyin: Öğrenciler (kişisel sınav programı ve kural kontrolleri), Dersler (aranabilir/sıralanabilir tablo ve sınava giren öğrenciler), Sınıflar (gerçek öğrenci/kapasite doluluğu ile sınıf programı) ve Günlük Oturumlar (gün × oturum matrisi). Uygulamanın herhangi bir yerinde bir öğrenciye, derse veya sınıfa tıklayarak oturma sıralı yoklama listelerini ve çapraz gezinmeyi içeren Detay Panelini açabilirsiniz.',
      },
    },
  },
  {
    id: 'exporting',
    copy: {
      en: {
        title: 'Exporting Schedules and Attendance Rosters',
        body: 'Use the Export buttons on the Dashboard, any view, or inside the Entity Detail Drawer to save formatted Excel workbooks (.xlsx), CSV files (.csv), or print-ready PDF documents (.pdf). Supported scopes include the full schedule package, all courses, a single course with its seated students per classroom, all classrooms, a single classroom attendance/sign-in sheet (with optional signature column), all students, a single student’s personal schedule, the daily matrix, and proctor attendance rosters.',
      },
      tr: {
        title: 'Çizelge ve Yoklama Listelerini Dışa Aktarma',
        body: 'Kontrol Paneli, tüm görünüm ekranları ve Varlık Detay Paneli üzerindeki Dışa Aktar menülerini kullanarak biçimlendirilmiş Excel (.xlsx), CSV (.csv) veya yazdırmaya hazır PDF (.pdf) çıktıları alabilirsiniz. Tam sınav paketi, ders listesi, tek dersin sınıf dağılımı ve öğrenci listesi, sınıf bazlı imza sütunlu yoklama listeleri, öğrenci kişisel programı, günlük matris ve gözetmen yoklama listeleri desteklenir.',
      },
    },
  },
  {
    id: 'faq',
    copy: {
      en: {
        title: 'Frequently Asked Questions',
        body: 'Common questions and troubleshooting tips for exam scheduling:',
        faqs: [
          {
            question: 'Why did the app report "No valid schedule could be generated"?',
            answer:
              'When no placement satisfies all mandatory rules (SR-01–SR-05) within the configured period and relaxation limits, the app refuses to show an invalid schedule (SR-08) and generates a Conflict Report on the Dashboard listing the blocked courses, affected students, and violated rules. Increase the allowed exam days/slots in Settings, enable relaxation, or add classroom capacity using the Data Editor.',
          },
          {
            question: 'Why was my input file rejected during import?',
            answer:
              'Check the reported line number and reason on the file card. Common causes are an unsupported extension (use .csv or .txt), a missing space in the classrooms heading line, a non-positive classroom capacity, or an attendance list referencing a student ID or course code not present in the Students or Courses files.',
          },
          {
            question: 'Why did the exam period grow to more days or slots than I selected?',
            answer:
              'When automatic relaxation (D-03) is enabled and the requested period cannot satisfy SR-01 and SR-02 (for example, 20 pairwise-conflicting courses require 7 days × 6 slots), the engine adds slots per day and then days step by step until a valid schedule is found. Every adjustment is listed on the Dashboard. You can adjust limits or disable relaxation in Settings.',
          },
          {
            question: 'I searched for a student and it says "No exams scheduled for this student."',
            answer:
              'Every student from AllStudents.csv is searchable even if they are not listed in any course in AllAttendanceLists.csv. Verify their enrollments in the Post-Import Data Editor if they should be registered for a course.',
          },
          {
            question: 'Can I edit data without modifying the CSV files externally?',
            answer:
              'Yes. Click Edit Data on any accepted card (or Edit Imported Data on Import Data) to add, edit, or delete students, courses, classroom capacities, and enrollments. You can also export your edited datasets back to CSV files for reuse.',
          },
          {
            question: 'How do I export a classroom sign-in sheet or a single student’s timetable?',
            answer:
              'Open Classrooms or Students (or click any entity to open the Detail Drawer) and use the Export button to pick Excel (.xlsx), CSV, or PDF. You can toggle the blank signature column, CSV delimiter, UTF-8 BOM, and institution header in Settings.',
          },
        ],
      },
      tr: {
        title: 'Sık Sorulan Sorular',
        body: 'Sınav planlama sürecinde en sık karşılaşılan sorular ve çözümleri:',
        faqs: [
          {
            question: 'Neden "Geçerli bir çizelge oluşturulamadı" uyarısı alıyorum?',
            answer:
              'Belirlenen sınav dönemi ve esnetme sınırları içinde zorunlu kuralları (SR-01–SR-05) sağlayan bir yerleşim bulunamazsa uygulama hatalı çizelge göstermez (SR-08) ve Kontrol Paneli’nde engellenen dersleri, etkilenen öğrencileri ve kuralı içeren bir Çakışma Raporu sunar. Ayarlar’dan izin verilen gün/oturum sınırlarını artırabilir, esnetmeyi açabilir veya Veri Düzenleyici ile sınıf kapasitesi ekleyebilirsiniz.',
          },
          {
            question: 'Yüklediğim veri dosyası neden reddedildi?',
            answer:
              'Dosya kartında belirtilen satır numarasını ve açıklamayı inceleyin. En yaygın nedenler desteklenmeyen dosya uzantısı (.csv veya .txt kullanın), sınıflar başlık satırında boşluk olmaması, pozitif tam sayı olmayan kapasite değeri veya devam listesinde Öğrenciler/Dersler dosyasında bulunmayan bir kodun geçmesidir.',
          },
          {
            question: 'Seçtiğimden daha fazla gün veya oturum neden oluşturuldu?',
            answer:
              'Otomatik dönem esnetme (D-03) açıkken seçilen dönem SR-01 ve SR-02 kurallarını sağlamıyorsa (örneğin birbirleriyle ortak öğrencisi olan 20 ders için 7 gün × 6 oturum gerekir), motor önce günlük oturum sayısını, ardından gün sayısını kademeli olarak artırır. Tüm adımlar Kontrol Paneli’nde listelenir; sınırları Ayarlar’dan değiştirebilirsiniz.',
          },
          {
            question: 'Bir öğrenciyi arattım ama "Bu öğrenci için planlanmış sınav yok" diyor.',
            answer:
              'Öğrenciler dosyasındaki tüm öğrenciler herhangi bir derse kayıtlı olmasalar bile aranabilir. Öğrencinin bir derse kayıtlı olması gerekiyorsa Veri Düzenleyici > Kayıt Listeleri sekmesinden kontrol edip ekleyebilirsiniz.',
          },
          {
            question:
              'CSV dosyalarını dışarıda düzenlemeden uygulama içinde değişiklik yapabilir miyim?',
            answer:
              'Evet. Veri İçe Aktar ekranında Verileri Düzenle butonuna tıklayarak öğrenci, ders, sınıf kapasitesi ve kayıt listelerini doğrudan güncelleyebilir ve düzenlenmiş dosyaları tekrar CSV olarak kaydedebilirsiniz.',
          },
          {
            question:
              'Sınıf bazlı imza/yoklama listesini veya tek öğrencinin programını nasıl dışa aktarırım?',
            answer:
              'Sınıflar veya Öğrenciler sayfasından ya da herhangi bir varlığa tıklayarak açılan Detay Paneli’nden Dışa Aktar menüsünü kullanarak Excel (.xlsx), CSV veya PDF çıktısı alabilirsiniz. İmza sütunu, CSV ayıracı, UTF-8 BOM ve kurum başlığı Ayarlar ekranından özelleştirilebilir.',
          },
        ],
      },
    },
  },
]
