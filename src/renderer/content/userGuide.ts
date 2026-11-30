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
        body: 'Prepare separate CSV files for students, courses, classroom capacities, and attendance lists. Import Data shows each file format.',
      },
      tr: {
        title: 'Veri Dosyalarını Hazırlama',
        body: 'Öğrenciler, dersler, sınıf kapasiteleri ve devam listeleri için ayrı CSV dosyaları hazırlayın. Veri İçe Aktar sayfasında dosya biçimleri gösterilir.',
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
        body: 'Scheduling requires four accepted input files. The dashboard reports the latest run and any changes to the exam period.',
      },
      tr: {
        title: 'Sınav Çizelgesi Oluşturma',
        body: 'Sınav planlaması için dört veri dosyasının da kabul edilmesi gerekir. Kontrol Paneli son planlama sonucunu ve sınav dönemindeki değişiklikleri gösterir.',
      },
    },
  },
  {
    id: 'rules',
    copy: {
      en: {
        title: 'Scheduling Rules',
        body: 'The scheduling rules cover student conflicts, the spacing of exams, room capacity, and room availability.',
      },
      tr: {
        title: 'Sınav Planlama Kuralları',
        body: 'Planlama kuralları öğrenci çakışmalarını, sınavlar arasındaki süreyi, sınıf kapasitesini ve sınıfların uygunluğunu kapsar.',
      },
    },
  },
  {
    id: 'views',
    copy: {
      en: {
        title: 'Reading the Results',
        body: 'Result links become available once a schedule exists. Select a room under Classrooms to see its exams by day and time slot.',
      },
      tr: {
        title: 'Sonuçları Okuma',
        body: 'Çizelge oluşturulduğunda sonuç bağlantıları açılır. Sınıflar sayfasında bir sınıf seçerek sınavları gün ve oturuma göre görüntüleyebilirsiniz.',
      },
    },
  },
  {
    id: 'exporting',
    copy: {
      en: {
        title: 'Exporting the Schedule',
        body: 'Schedule export is unavailable in this build.',
      },
      tr: {
        title: 'Çizelgeyi Dışa Aktarma',
        body: 'Bu sürümde çizelge dışa aktarma kullanılamıyor.',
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
