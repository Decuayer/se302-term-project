// Fictional room, exam, and student data for the M2 renderer prototype.
export const seatMapSample = {
  classroom: { en: 'Amphitheatre A', tr: 'Amfi A' },
  layout: { en: 'Amphitheatre with a centre aisle', tr: 'Orta koridorlu amfi' },
  courseCode: 'SE302',
  course: { en: 'Software Engineering', tr: 'Yazılım Mühendisliği' },
  exam: { en: 'Final exam', tr: 'Final sınavı' },
  time: '09:30–11:00',
  rows: [
    { label: 'A', students: ['Ada Yılmaz', null, 'Mert Acar', 'İpek Kaya'] },
    {
      label: 'B',
      students: ['Selin Arı', 'Deniz Akın', null, 'Ece Demir', null, 'Can Şahin'],
    },
    {
      label: 'C',
      students: [
        'Lara Aydın',
        null,
        'Eren Koç',
        'Elif Güneş',
        'Ali Yıldız',
        null,
        'Duru Çelik',
        'Bora Aslan',
      ],
    },
    {
      label: 'D',
      students: [
        'Zeynep Uçar',
        'Arda Öz',
        null,
        'Sude Eren',
        null,
        'Mina Polat',
        'Emir Tekin',
        'Aslı Sert',
      ],
    },
  ],
} as const
