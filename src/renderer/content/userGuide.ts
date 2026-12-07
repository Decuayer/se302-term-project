import type { Language } from './messages'

interface GuideSection {
  id: string
  copy: Record<Language, { title: string; body: string }>
}

export const USER_GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'getting-started',
    copy: {
      en: {
        title: 'Getting Started',
        body: 'Select Get Started on Home to review the four required datasets in order. Use Back to revisit an earlier step.',
      },
      tr: {
        title: 'Başlangıç',
        body: 'Gerekli dört veri dosyasını sırayla gözden geçirmek için Ana Sayfa’da Başlayalım’ı seçin. Önceki adımlara Geri ile dönebilirsiniz.',
      },
    },
  },
  {
    id: 'input-files',
    copy: {
      en: {
        title: 'Preparing Input Files',
        body: 'Use four CSV files. After the header, list one student ID per line (Std_ID_001), one course code per line (CourseCode_01), or one classroom and capacity per line (Classroom_01;40). In attendance, put the course code on one line and its bracketed student list on the next, followed by a blank line.',
      },
      tr: {
        title: 'Veri Dosyalarını Hazırlama',
        body: 'Dört ayrı CSV kullanın. Başlıktan sonra öğrenci dosyasında satır başına bir numara (Std_ID_001), ders dosyasında bir ders kodu (CourseCode_01), sınıf dosyasında ise sınıf ve kapasite (Classroom_01;40) yazın. Devam listesinde ders kodunu bir satıra, köşeli parantez içindeki öğrenci listesini sonraki satıra yazın ve ardından boş bir satır bırakın.',
      },
    },
  },
  {
    id: 'importing',
    copy: {
      en: {
        title: 'Importing and Replacing Files',
        body: 'Review each file’s status on Import Data. Setup advances only when the current file is accepted. If validation rejects a file, review its reported issues before replacing it.',
      },
      tr: {
        title: 'Dosyaları İçe Aktarma ve Değiştirme',
        body: 'Veri İçe Aktar sayfasında her dosyanın durumunu inceleyin. Kurulum, geçerli dosya kabul edildiğinde ilerler. Reddedilen bir dosyayı değiştirmeden önce bildirilen hataları gözden geçirin.',
      },
    },
  },
  {
    id: 'scheduling',
    copy: {
      en: {
        title: 'Generating a Schedule',
        body: 'Once all four files are accepted, choose the exam days and slots per day on Import Data, then select Generate Schedule. The dashboard reports the result and any changes to the exam period.',
      },
      tr: {
        title: 'Sınav Çizelgesi Oluşturma',
        body: 'Dört dosya da kabul edildiğinde Veri İçe Aktar ekranında gün ve günlük oturum sayılarını seçip Çizelge Oluştur’a basın. Kontrol Paneli sonucu ve sınav dönemindeki değişiklikleri gösterir.',
      },
    },
  },
  {
    id: 'rules',
    copy: {
      en: {
        title: 'Scheduling Rules',
        body: 'A student may have at most two exams per day. Their exams cannot be in the same or in consecutive slots. A classroom may host only one exam per slot and must have enough seats.',
      },
      tr: {
        title: 'Sınav Planlama Kuralları',
        body: 'Bir öğrenciye aynı gün en fazla iki sınav atanabilir. Sınavlar aynı veya ardışık oturumlara konulamaz. Bir sınıf bir oturumda tek sınav alabilir ve kapasitesi öğrenci sayısını karşılamalıdır.',
      },
    },
  },
  {
    id: 'views',
    copy: {
      en: {
        title: 'Reading the Results',
        body: 'Use Students to search by ID, Courses to see each course’s day, time and room, Classrooms to see the timetable of one room, and Daily Slots to see exams across rooms by day and time.',
      },
      tr: {
        title: 'Sonuçları Okuma',
        body: 'Öğrenciler ekranında numarayla arayın. Dersler ekranında her dersin gününü, saatini ve sınıfını, Sınıflar ekranında seçilen sınıfın çizelgesini, Günlük Oturumlar ekranında ise tüm sınıflardaki sınavları görün.',
      },
    },
  },
  {
    id: 'exporting',
    copy: {
      en: {
        title: 'Exporting the Schedule',
        body: 'The student timetable and daily matrix have Print controls. File export through the desktop application is pending.',
      },
      tr: {
        title: 'Çizelgeyi Dışa Aktarma',
        body: 'Öğrenci çizelgesi ve günlük oturum tablosunda Yazdır seçeneği bulunur. Masaüstü uygulamasında dosyaya dışa aktarma henüz hazır değil.',
      },
    },
  },
  {
    id: 'faq',
    copy: {
      en: {
        title: 'Frequently Asked Questions',
        body: 'If no result is available, check the input file statuses and the last scheduling result on the dashboard.',
      },
      tr: {
        title: 'Sık Sorulan Sorular',
        body: 'Sonuç görünmüyorsa Kontrol Paneli’nde veri dosyalarının durumunu ve son sınav planlama sonucunu kontrol edin.',
      },
    },
  },
]
