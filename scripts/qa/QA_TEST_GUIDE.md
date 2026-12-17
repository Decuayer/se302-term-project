# Exam Scheduler — Kapsamlı Kullanıcı (UAT & QA) Test Planı ve Senaryo Kılavuzu

Bu doküman, **Exam Scheduler (SE302 Section 1, Team 11)** masaüstü uygulamasını bir son kullanıcı (Öğrenci İşleri / QA Test Mühendisi) gözüyle uçtan uca test edebilmeniz için hazırlanmış **26 izole senaryo veri setini** (`tmp/qa-scenarios/01..26`) ve **4 ek etkileşimli fonksiyonel test süitini (Suite H–K)** kapsar.

> **Doğrulama Garantisi:** Üretilen tüm 26 senaryo klasörü, projenin gerçek `CsvParserService`, `DataStore`, `ExamSchedulerEngine` ve `ScheduleConstraintValidator` modüllerinden geçirilerek doğrulanmıştır. Çözülebilir tüm senaryolarda sert kısıt ihlali sayısı **`0` (sıfır)** olarak teyit edilmiştir.

---

## 1. Test Stratejisi, Metodoloji ve Ön Hazırlık

### Uygulanan QA Test Teknikleri
- **Smoke Testing (Duman Testi):** Minimum geçerli veri seti ile temel uçtan uca akış (`01`).
- **Equivalence Partitioning (Eşdeğerlik Bölümleme):** Geçerli CSV/TXT, esnek ayırıcılar, geçersiz uzantı/encoding/sözdizimi sınıfları (`17`, `19`, `20`, `21`, `22`).
- **Boundary Value Analysis — BVA (Sınır Değer Analizi):** Kapasite `N` ve `N+1` (`05`), SR-01/SR-02 5×4'te tam 10 ders sınırı (`03`), D-03 esnetme üst sınırı tam 30 ders (`11`) ve 30+1=31 ders (`14`), 0-byte boş dosya (`19`).
- **Decision Table & Combinatorial Testing:** Algoritma profilleri (`Balanced`, `Minimize Classrooms`, `Day Balance First`, `Chronological`), çoklu oda açık/kapalı, esnetme sırası (`slotThenDay` vs `dayThenSlot` vs kapalı) (`06`, `07`, `10`, `12`, `14`).
- **State Transition Testing:** İçe Aktar → Değiştir (Replace) → Sil (Remove) → Uygulama İçi Düzenle (CRUD) → Dışa Aktar → Tekrar İçe Aktar (`22`, Suite H).
- **Non-Functional Testing (Performans, Stres, İptal, Timeout, L10n, Offline):** Büyük veri akıcılığı (`24`), 60 sn zaman aşımı (`25`), zorlayıcı backtracking (`26`), Türkçe UTF-8/BOM (`18`), çevrimdışı çalışma (Suite K).

### Test Öncesi Hazırlık
1. Tüm senaryo klasörleri **`tmp/qa-scenarios/`** altındadır. İstediğiniz zaman baştan üretmek veya doğrulamak için:
   ```bash
   node scripts/qa/generate_scenarios.mjs
   node --experimental-transform-types scripts/qa/verify_scenarios.mjs
   ```
2. Uygulamayı başlatın (`npm run dev` veya kurulu Windows `.exe`).
3. **Ayarlar (Settings)** sayfasından **"Varsayılanlara Sıfırla (T-0 / D-10)"** butonuna tıklayarak temiz başlangıç yapın (Varsayılan: `5 gün × 4 oturum`, esnetme açık `max 6 oturum / max 10 gün`, çoklu oda açık, timeout `60 sn`).
4. Her senaryoya geçerken **Import Data** ekranında 4 dosyayı (sürükle-bırak veya dosya seçiciyle) yeni senaryo klasöründen yükleyin. Önceki senaryodan kalan bir kategori kalmadığından emin olun (gerekirse **Dosyayı Kaldır / Remove file** kullanın).

---

## 2. Önemli QA Ön Bulguları (Mevcut Kod Tabanı Notları)

Testleri koşarken **"beklenen bilinen davranış"** ile **"gerçek yeni bug"** ayrımını net yapabilmeniz için doğrulama sırasında gerçek motorda gözlemlenen 3 kritik nokta:

| # | Konu | Mevcut Davranış | QA Değerlendirmesi |
|---|---|---|---|
| **N-1** | **Çözümsüz Senaryolar (`D3-6` Stub)** | `src/core/constraints/ConflictReport.ts` içindeki `buildConflictReport()` henüz `NotImplementedError('D3-6')` fırlatıyor. Çözümsüz senaryolarda (`13`, `14`, `16`) sistem **asla geçersiz çizelge göstermiyor (SR-08 korunuyor)** ancak detaylı çakışma raporu yerine `"The scheduling engine is not available yet (task D3-6)."` mesajı dönüyor. | Bilinen açık görev (`D3-6`). Uygulama çökmemeli, eski veya bozuk çizelge ekrana gelmemeli. D3-6 tamamlandığında bu senaryolar detaylı çakışma raporu göstermelidir. |
| **N-2** | **0 Öğrencili Derslerin Planlanması (Senaryo `08` & `17`)** | `validateCrossReferences` import sırasında *"X course(s) have no registered students and need no exam"* uyarısı veriyor; fakat `ExamSchedulerEngine` 0 öğrencili derslere de bir zaman dilimi ve sınıf atıyor (`08`'de 4 aktif + 2 boş = 6 atama). | **Raporlanabilir QA Bulgusu (Low/Medium):** Uyarı metni "sınav gerekmez" derken motor boş dersleri yine de çizelgeye ekliyor. Ürün kararı olarak netleştirilip Issue açılabilir. |
| **N-3** | **Oda×Slot Darboğazında Ön Kontrol Eksikliği (Senaryo `15`)** | 1 sınıf ve 65 bağımsız ders (0 öğrenci çakışması) verildiğinde `periodCanFit()` yalnızca öğrenci çakışma kliğini kontrol ediyor; `ders sayısı > oda × gün × oturum` kontrolü yapmadığı için motor backtrack aramasına girip zaman aşımına (timeout) düşüyor. | **Raporlanabilir QA Bulgusu (Medium / Performance):** Basit bir güvercin yuvası (pigeonhole) ön kontrolü eklense 1 ms içinde reddedilebilecek durum 60 sn bekletiyor. |

---

## 3. Hızlı Senaryo Özet Matrisi (26 Senaryo)

| ID | Klasör Adı | Süit | Gereksinimler | Beklenen Import | Beklenen Motor Sonucu (Varsayılan 5×4) |
|---|---|---|---|---|---|
| 01 | `01_smoke_minimal` | A | FR-01..08, SR-03 | 4 Accepted | Çözüldü: `5×4` (1 gün, 1 sınıf, 1 atama) |
| 02 | `02_happy_path_default_5x4` | A | FR-08..13, SR-06, SR-07 | 4 Accepted | Çözüldü: `5×4` (0 esnetme, 12 atama, 5 gün dengeli) |
| 03 | `03_exact_boundary_sr01_sr02` | A | SR-01, SR-02, SR-04 | 4 Accepted | Çözüldü: `5×4` (Std_ID_001 günde tam 2 sınav, ardışıksız) |
| 04 | `04_zero_conflict_parallel_rooms` | A | SR-05 | 4 Accepted | Çözüldü: `5×4` (16 atama, aynı slotta max 2 sınav) |
| 05 | `05_boundary_exact_capacity` | A | SR-03, D-04 | 4 Accepted | Çözüldü: `5×4` (her ders kendine uyan en küçük sınıfta) |
| 06 | `06_multi_room_split_exact` | B | D-04, SR-03, SR-05 | 4 Accepted | Çözüldü: `5×4` (9 atama: `MEGA_95` 3 oda, `LARGE_75` 2 oda) |
| 07 | `07_room_preservation_and_strategy` | B | D-04 Amend., D-10, SR-07 | 4 Accepted | Çözüldü: `5×4` (Balanced: 5 oda vs Minimize: 2 oda) |
| 08 | `08_idle_rooms_examless_students` | B | D-07, #17, #19 | 4 Accepted + Warning | Çözüldü: `5×4` (boş sınıflar & sınavsız öğrenciler aranabilir) |
| 09 | `09_relaxation_slots_only_5x5` | C | D-02, D-03, SR-02 | 4 Accepted | Çözüldü: `5×5` (1 esnetme: `Ek oturum 5`) |
| 10 | `10_relaxation_slots_and_days_7x6` | C | D-03, Settings | 4 Accepted | Çözüldü: `7×6` (4 esnetme: `5×5→5×6→6×6→7×6`) |
| 11 | `11_relaxation_max_limit_10x6` | C | D-03 (BVA Üst Sınır) | 4 Accepted | Çözüldü: `10×6` (7 esnetme, 30 ders tam sınırda) |
| 12 | `12_algorithm_presets_comparison` | C | Settings, D-10, SR-06/07 | 4 Accepted | Çözüldü: `5×4` (4 profilin hepsi farklı dağılım üretir) |
| 13 | `13_unsolvable_capacity_exceeds_total` | D | SR-03, SR-08 | 4 Accepted + Cap. Warning | Çözümsüz (SR-08 / D3-6 uyarısı, geçersiz çizelge yok) |
| 14 | `14_unsolvable_clique_over_max_31` | D | D-03 (BVA +1), SR-08 | 4 Accepted | Varsayılanda Çözümsüz (`10×6`); `maxDays=11` ile Çözüldü! |
| 15 | `15_unsolvable_room_bottleneck` | D | SR-05, SR-08, D-05 | 4 Accepted | 60 sn Timeout (Bkz. QA Bulgu N-3); 2. oda eklenince çözülür |
| 16 | `16_unsolvable_single_seat_room` | D | Release Plan 6.10, SR-08 | 4 Accepted + Cap. Warning | Çözümsüz (SR-08 / D3-6 uyarısı) |
| 17 | `17_parser_valid_warnings_and_quirks` | E | FR-01..06, #16, #51 | 4 Accepted + 10 Warning | Çözüldü: `5×4` (BOM, `.txt`, CR/LF, `;`/boşluk, çok satır) |
| 18 | `18_turkish_unicode_and_special_ids` | E | L10n, UTF-8, Export | 4 Accepted | Çözüldü: `5×4` (Türkçe karakterler UI ve Export'ta sağlam) |
| 19 | `19_invalid_file_basics` | F | FR-06, NFR-03 | Hepsi Rejected | Uzantı, 0-byte, boşluk, yalnız başlık, non-UTF-8 reddi |
| 20 | `20_invalid_category_mismatch` | F | FR-06, NFR-03 | Hepsi Rejected | Yanlış karta yanlış dosya tespiti (4 kombinasyon) |
| 21 | `21_invalid_syntax_errors` | F | FR-01..04, NFR-03 | Hepsi Rejected | Satır numaralı `ParseError` mesajları (11 varyasyon) |
| 22 | `22_invalid_cross_references` | F | FR-06, FR-07 | Attendance Rejected | Bilinmeyen ders/öğrenci (`and 2 more`) + Replace testi |
| 23 | `23_realistic_izmir_uni_medium` | G | Uçtan Uca Gerçekçi | 4 Accepted | Çözüldü: `5×4` (~3 sn, 46 atama, 4 çoklu oda havuz dersi) |
| 24 | `24_stress_large_responsive_10s` | G | NFR-02, #26, Plan 7.1-7.6 | 4 Accepted | Uzun koşum (~10-25 sn): UI donmamalı, Cancel çalışmalı |
| 25 | `25_stress_timeout_60s` | G | D-05, #26, Plan 7.7 | 4 Accepted | 60 sn (veya ayardan 5 sn) sonra temiz `TIMEOUT` mesajı |
| 26 | `26_high_backtrack_adversarial` | G | D4-1, D4-2 (MRV) | 4 Accepted | Çözüldü: `5×5` (`backtrackCount > 0`, 0 ihlal) |

---

## 4. Detaylı Senaryo Test Adımları

### Suite A: Smoke ve Çekirdek Zorunlu Kurallar (SR-01 – SR-05)

#### Senaryo 01 — `01_smoke_minimal` (Minimum Sınır / Smoke Test)
- **Amaç:** En küçük geçerli veriyle (1 öğrenci, 1 ders, 1 sınıf kapasite=1) tüm ekranların çökmeden çalıştığını doğrulamak.
- **Adımlar:**
  1. `01_smoke_minimal/` içindeki 4 CSV dosyasını yükleyin.
  2. Dönemi `5 gün × 4 oturum` bırakıp **Generate Schedule / Çizelge Oluştur** butonuna tıklayın.
  3. Dashboard, Dersler, Sınıflar, Öğrenciler ve Günlük Oturumlar ekranlarını tek tek gezin.
- **Beklenen Sonuç:**
  - Import: 4 kart `Accepted` (1 öğrenci, 1 ders, 1 sınıf, 1 yoklama), 0 uyarı.
  - Planlama: 0 esnetme, `1 atama`, `1 kullanılan gün`, `1 kullanılan sınıf`.
  - Sınıflar görünümünde `Classroom_01` doluluk `1 / 1 (%100)`.
  - **Ek Sınır Testi:** Import ekranında `1 gün × 1 oturum` seçip tekrar çalıştırın → yine 0 esnetme ile çözülmelidir.

#### Senaryo 02 — `02_happy_path_default_5x4` (Standart Mutlu Yol)
- **Amaç:** 3 bölüm, 12 ders, 90 öğrenci, 6 farklı kapasiteli sınıf ile varsayılan `5×4` döneminde esnetmesiz optimal dağıtımı test etmek.
- **Adımlar:**
  1. 4 dosyayı yükleyin ve `5×4` ile çalıştırın.
  2. Dashboard istatistiklerini ve esnetme durumunu kontrol edin.
  3. **Günlük Oturumlar (Daily Slots)** ekranında günlere düşen sınav sayılarını sayın.
  4. **Dersler (Courses)** ekranında bir derse tıklayıp detay çekmecesini (Entity Detail Drawer) açın.
- **Beklenen Sonuç:**
  - Esnetme uygulanmaz (*"No adjustments"* / *"Düzenleme yapılmadı"*).
  - 12 dersin tamamı 5 güne dengeli yayılır (günde 2 veya 3 sınav — **SR-06**).
  - Tüm dersler kapasitesine uyan en küçük sınıflara atanır (`Room_L1`/`Room_L2` gereksiz işgal edilmez — **D-04**).

#### Senaryo 03 — `03_exact_boundary_sr01_sr02` (SR-01 & SR-02 Matematiksel Tam Sınır)
- **Amaç:** `Std_ID_001` ve `Std_ID_002` tüm 10 derse kayıtlıdır. `5 gün × 4 oturum` döneminde bir öğrenci günde max 2 (SR-01) ve ardışık olmayacak şekilde (SR-02) toplam **en fazla `5 × 2 = 10`** sınava girebilir.
- **Adımlar:**
  1. 4 dosyayı yükleyin ve `5×4` ile çalıştırın.
  2. **Öğrenciler (Students)** sayfasına gidip `Std_ID_001` öğrencisini arayın ve kişisel takvimini inceleyin.
- **Beklenen Sonuç:**
  - Esnetme olmadan `5×4`'te çözülür.
  - `Std_ID_001`'in 5 günün **her birinde tam 2 sınavı** vardır (asla 3 değil — **SR-01**).
  - Her günkü 2 sınav arasında **en az 1 boş oturum** vardır (örn. `09:00–11:00` ve `14:00–16:00`; asla `09:00` ve `11:30` yan yana değil — **SR-02**).
  - Aynı oturumda iki sınavı yoktur (**SR-04**).
  - **Bonus Negatif Sınır Testi:** Import → **Veri Düzenleyici (Data Editor)** üzerinden `CourseCode_11` adında yeni ders ekleyip `Std_ID_001`'i içine ekleyin ve tekrar `5×4` çalıştırın → bu kez 11 ders 5×4'e sığamayacağı için motor **otomatik olarak `5×5` (veya `6×4`) yönünde esnetme** yapmak zorundadır!

#### Senaryo 04 — `04_zero_conflict_parallel_rooms` (Oda Çakışması Önleme — SR-05)
- **Amaç:** 16 dersin öğrencileri tamamen ayrıktır (0 öğrenci çakışması), fakat sadece 2 sınıf (`Room_A`, `Room_B`) vardır.
- **Adımlar:**
  1. Varsayılan `5×4` ile çalıştırın → **Günlük Oturumlar** ve **Sınıflar** ekranından her `(gün, oturum)` hücresinde en fazla 2 sınav olduğunu doğrulayın (**SR-05**).
  2. Import ekranında dönemi **`2 gün × 4 oturum`** yapın (`2 × 4 × 2 oda = 16` tam kapasite!) ve çalıştırın.
  3. Import ekranında dönemi **`1 gün × 4 oturum`** yapın (`1 × 4 × 2 oda = 8 < 16`) ve çalıştırın.
- **Beklenen Sonuç:**
  - Adım 1 & 2: Esnetmesiz çözülür, hiçbir odada aynı slotta 2 ders çakışmaz.
  - Adım 3: 1×4'te sığmadığı için motor otomatik esnetme yapar (`1×5 → 1×6 → 2×6` şeklinde genişleyip 16 dersi yerleştirir).

#### Senaryo 05 — `05_boundary_exact_capacity` (Kapasite BVA: N ve N+1 — SR-03 & D-04)
- **Amaç:** Kapasiteleri `10, 20, 30, 50` olan sınıflara `10, 11, 20, 21, 30, 31, 50, 50` kişilik derslerin yerleşimini kontrol etmek.
- **Adımlar:**
  1. 4 dosyayı yükleyip `5×4` ile çalıştırın.
  2. **Dersler** ve **Sınıflar** görünümlerinde her dersin hangi sınıfa atandığını tablo ile karşılaştırın.
- **Beklenen Sonuç:**
  - `CAP_10` (10) → **`Room_10`** (10/10, %100)
  - `CAP_11` (11) → **`Room_20`** (asla `Room_10` değil! `11 > 10` sınır+1 testi)
  - `CAP_20` (20) → **`Room_20`** (20/20, %100)
  - `CAP_21` (21) → **`Room_30`**
  - `CAP_30` (30) → **`Room_30`** (30/30, %100)
  - `CAP_31` (31) → **`Room_50`**
  - `CAP_50_A` (50) ve `CAP_50_B` (50) → İkisi de **`Room_50`**, fakat **farklı zaman dilimlerinde** (SR-05)!

---

### Suite B: Çoklu Sınıfa Bölme, Oda Optimizasyonu ve Boş Varlıklar (D-04, D-07, D-10)

#### Senaryo 06 — `06_multi_room_split_exact` (Çoklu Sınıfa Bölme — D-04)
- **Amaç:** En büyük sınıf 50 kişilikken `MEGA_95` (95 öğrenci) ve `LARGE_75` (75 öğrenci) derslerinin bölünme kuralını doğrulamak.
- **Adımlar:**
  1. Varsayılan ayarlarla (`allowMultiRoomCourses = açık`) `5×4` çalıştırın.
  2. **Dersler** ekranında `MEGA_95` ve `LARGE_75` satırlarını inceleyin.
  3. **Sınıflar** ekranında her parçanın öğrenci sayısının o sınıfın kapasitesini aşmadığını kontrol edin.
  4. `MEGA_95` ve `LARGE_75`'in bölünmüş parçalarındaki toplam öğrenci sayılarının sırasıyla **tam 95** ve **tam 75** olduğunu ve hiçbir öğrencinin 2 odada birden görünmediğini kontrol edin.
  5. **Ayarlar (Settings) → Algoritma** sekmesinden *"Tek sınıfa sığmayan derslerin birden fazla sınıfa bölünmesine izin ver (D-04)"* seçeneğini **KAPATIN**, kaydedin ve tekrar çalıştırın!
  6. Test sonrası bu ayarı tekrar **AÇIK** konuma getirin.
- **Beklenen Sonuç:**
  - Açıkken: Toplam **9 atama** (6 ders: `MEGA_95` 3 oda `50+40+15` aynı slotta; `LARGE_75` 2 oda `50+25` aynı slotta tam %100 doluluk; diğer 4 ders tek odada!).
  - Kapalıyken: Çözümsüz (SR-08 / D3-6 mesajı) — geçersiz çizelge gösterilmez!

#### Senaryo 07 — `07_room_preservation_and_strategy` (Amfi Koruma & Balanced vs Minimize Rooms)
- **Amaç:** `Amphitheater_100` (100) ve 4 adet 25'lik sınıf varken küçük 18'lik derslerin büyük amfiyi gereksiz işgal etmemesini ve **Balanced** vs **Minimize Classrooms** farkını ölçmek.
- **Adımlar:**
  1. Varsayılan **Balanced (D-10)** profiliyle çalıştırın → Dashboard'daki **Kullanılan Sınıf Sayısı** ve **Sınıflar** sayfasındaki dağılımı not edin.
  2. **Ayarlar → Algoritma → Hızlı Profiller** bölümünden **Minimum Sınıf Kullanımı (Minimize Classrooms)** profilini seçip kaydedin ve aynı veriyi tekrar çalıştırın.
  3. Ayarları tekrar **Balanced** (varsayılan) yapın.
- **Beklenen Sonuç:**
  - `BIG_HALL_90` her iki modda da `Amphitheater_100`'e gider; hiçbir `SM_01..SM_09` dersi `Amphitheater_100`'e konmaz (**D-04 Amendment**).
  - **Balanced** modunda: **5 sınıf** kullanılır (`Class_A..D` dengeli paylaşır).
  - **Minimize Classrooms** modunda: Yalnızca **2 sınıf** kullanılır (`Amphitheater_100` + `Class_A`), diğer 3 oda tamamen boş bırakılır!

#### Senaryo 08 — `08_idle_rooms_examless_students` (Boş Sınıflar, Sınavsız Öğrenciler, 0 Öğrencili Dersler)
- **Amaç:** Karar **D-07**, Issue **#17** (gerçek sınıf kapasitesi) ve **#19** (sınavsız öğrencilerin aranabilmesi) doğrulaması.
- **Adımlar:**
  1. 4 dosyayı yükleyin → Attendance kartındaki uyarıyı okuyun.
  2. Çizelgeyi oluşturun.
  3. **Öğrenciler** ekranında `Std_ID_025` (hiçbir dersi olmayan öğrenci) arayın.
  4. **Sınıflar** ekranında `Idle_Room_40`, `Idle_Room_60`, `Idle_Hall_100` sınıflarını kontrol edin.
  5. **Dersler** ekranında `CourseCode_05_EmptyList` ve `CourseCode_06_Omitted` durumunu gözlemleyin.
- **Beklenen Sonuç:**
  - Import: Attendance kartında **Warning**: *"2 course(s) have no registered students and need no exam: CourseCode_05_EmptyList, CourseCode_06_Omitted."* (Durum yine de `Accepted`).
  - Öğrenciler: `Std_ID_025` arama sonuçlarında görünür ve seçildiğinde *"sınavı bulunmamaktadır"* mesajı gösterir (**#19**).
  - Sınıflar: Boş kalan 3 sınıf da listede görünür, sınav sayısı `0`, kapasiteleri gerçek değerleri (`40`, `60`, `100`) olarak listelenir (**#17**).
  - *(Not: Bkz. QA Bulgu N-2 — 0 öğrencili 2 ders şu an 0 öğrenciyle de olsa atama listesinde görünmektedir.)*

---

### Suite C: Dönem Esnetme ve Algoritma Ayarları (D-02, D-03, Settings)

#### Senaryo 09 — `09_relaxation_slots_only_5x5` (Tek Adım Esnetme & Ek Oturum Etiketi)
- **Amaç:** 12 derslik tam çakışma kliği `5×4`'te (max 10) sığmaz → motor tam 1 adımda `5×5`'e genişletmelidir.
- **Adımlar:**
  1. `5×4` bırakıp çalıştırın.
  2. Toast bildirimini ve Dashboard'daki **Yapılan Düzenlemeler (Adjustments)** listesini kontrol edin.
  3. **Günlük Oturumlar** ekranında 5. oturum etiketini hem **TR** hem **EN** dilinde kontrol edin.
- **Beklenen Sonuç:**
  - Tam 1 esnetme adımı: `addSlotPerDay → 5 gün × 5 oturum`.
  - 5. oturum etiketi İngilizce'de **`Extra slot 5`**, Türkçe'de **`Ek oturum 5`** görünmelidir (**D-02**, #76).
  - Hiçbir öğrenci ardışık slotlara (`Slot 3` ve `Ek oturum 5` → indeks 3 ve 4 ardışıktır!) düşmemelidir.

#### Senaryo 10 — `10_relaxation_slots_and_days_7x6` (Çoklu Esnetme & Esnetme Politikaları)
- **Amaç:** 20 derslik tam klik ile 3 farklı esnetme ayarını karşılaştırmak.
- **Adımlar:**
  1. **Test 10A (Varsayılan `slotThenDay`):** `5×4` ile çalıştırın.
  2. **Test 10B (`dayThenSlot`):** Ayarlar → Sınav Dönemi ve Esnetme → Genişletme Sırası: **"Önce gün ekle, sonra günlük oturum ekle"** seçip kaydedin ve `5×4` ile tekrar çalıştırın.
  3. **Test 10C (`Esnetme Kapalı`):** Ayarlar'dan *"Otomatik dönem esnetme"* kutusunu **kapatıp** kaydedin ve `5×4` ile çalıştırın.
  4. Ayarları varsayılana sıfırlayın.
- **Beklenen Sonuç:**
  - **10A:** 4 esnetme adımı (`5×5 → 5×6 → 6×6 → 7×6`), sonuç **`7 gün × 6 oturum`** (20 atama, 0 ihlal).
  - **10B:** 5 esnetme adımı (`6×4 → 7×4 → 8×4 → 9×4 → 10×4`), sonuç **`10 gün × 4 oturum`** (hiç `Ek oturum` eklenmeden!).
  - **10C:** Çözümsüz (SR-08 / D3-6 mesajı).

#### Senaryo 11 — `11_relaxation_max_limit_10x6` (D-03 Üst Sınır BVA: Tam 30 Ders)
- **Amaç:** Varsayılan D-03 üst limiti olan `10 gün × 6 oturum` tam kapasitesinin (günde 3 × 10 gün = 30 ders) son damlasına kadar çözülebildiğini kanıtlamak.
- **Adımlar:** `5×4` bırakıp çalıştırın.
- **Beklenen Sonuç:**
  - 7 esnetme adımı (`5×5 → 5×6 → 6×6 → 7×6 → 8×6 → 9×6 → 10×6`).
  - **`10 gün × 6 oturum`** boyutunda, 30 atama, 0 ihlal, ~0.5 saniyede çözülür! Her günde tam 3 sınav vardır (Slot 0, 2, 4 veya 1, 3, 5).

#### Senaryo 12 — `12_algorithm_presets_comparison` (4 Algoritma Profili + Takvim Tarihi)
- **Amaç:** Ayarlar sayfasındaki 4 hazır profil, `Slot Preference: Latest` ve `Start Date + Skip Weekends` özelliklerinin gerçek etkisini karşılaştırmak.
- **Adımlar:**
  1. Veriyi yükleyin. Sırasıyla aşağıdaki 5 konfigürasyonu Ayarlar'dan kaydedip her seferinde çizelgeyi yeniden oluşturun ve Dashboard metriklerini karşılaştırın:
     - **A) Balanced (D-10 Default):** 6 sınıf, 5 gün, skor `6`.
     - **B) Minimize Classrooms:** **4 sınıf** (2 sınıf tasarruf!), 5 gün, skor `4`.
     - **C) Day Balance First:** 6 sınıf, 5 gün, günler eşit 3-3-3-3-3 dağılım.
     - **D) Chronological Packing:** 6 sınıf, **3 gün** (tüm sınavlar ilk 3 güne sıkıştırılır!), skor `3`.
     - **E) Özel Test:** `Slot Preference = Latest` seçin + `Start Date = 2026-12-24` (Perşembe) ve `Skip Weekends = Açık` yapın → Export aldığınızda Gün 1 = 24 Ara (Per), Gün 2 = 25 Ara (Cum), Gün 3 = **28 Ara (Pzt)** (Cumartesi/Pazar atlanmış!) olmalıdır!
  2. Test bitince Ayarları varsayılana sıfırlayın.

---

### Suite D: Çözümsüz Senaryolar / SR-08 Negatif Motor Testleri

> **Hatırlatma (SR-08):** Bu 4 senaryonun hiçbirinde ekrana geçersiz bir çizelge **gelmemelidir**. Bir önceki başarılı senaryodan kalan çizelgenin yeni başarısız çalıştırmada güncel sonuç gibi gösterilmediğini de özellikle kontrol edin!

#### Senaryo 13 — `13_unsolvable_capacity_exceeds_total` (Toplam Kapasite Aşımı)
- **Adımlar:** 4 dosyayı yükleyin → Classrooms kartındaki uyarıyı kontrol edin → Çalıştırın.
- **Beklenen Sonuç:**
  - Import: Classrooms kartında **Warning**: *"MEGA_120 has 120 students but all classrooms together seat only 80."*
  - Çalıştırma: Geçersiz çizelge gösterilmez (SR-08; mevcut buildde D3-6 mesajı).

#### Senaryo 14 — `14_unsolvable_clique_over_max_31` (D-03 Üst Sınır + 1 ve Ayarlar İle Kurtarma)
- **Adımlar:**
  1. Varsayılan ayarlarla (`maxDays = 10`) çalıştırın → **Çözümsüz** olmalı (31 > 30).
  2. **Ayarlar → Sınav Dönemi ve Esnetme** sekmesinde **Maksimum Sınav Günü = `11`** yapıp kaydedin ve tekrar çalıştırın!
  3. Ayarları varsayılana sıfırlayın.
- **Beklenen Sonuç:**
  - Adım 1: Anında (~3 ms) reddedilir (`periodCanFit` ön kontrolü sayesinde donmaz!).
  - Adım 2: **`11 gün × 6 oturum`** olarak **BAŞARIYLA ÇÖZÜLÜR** (31 atama, 0 ihlal)!

#### Senaryo 15 — `15_unsolvable_room_bottleneck` (Oda×Slot Darboğazı + Data Editor İle Kurtarma)
- **Adımlar:**
  1. *(Hızlı test için Ayarlar → Timeout = `5` sn yapabilirsiniz.)* 4 dosyayı yükleyip çalıştırın → Zaman aşımı (`TIMEOUT`) veya çözümsüzlük gözlemleyin (Bkz. QA Bulgu N-3).
  2. **Import → Veri Düzenleyici → Sınıflar** sekmesinden `Room_2` (kapasite `10`) ekleyin ve tekrar çalıştırın!
- **Beklenen Sonuç:**
  - Adım 1: Geçersiz çizelge üretilmez; timeout sonrası uygulama kullanılabilir kalır.
  - Adım 2: 2. oda eklendikten sonra 65 ders 6×6 (72 oda-slot) veya 7×5 döneminde rahatça **çözülür**!

#### Senaryo 16 — `16_unsolvable_single_seat_room` (Release Test Plan Adım 6.10)
- **Adımlar:** 1 kişilik tek sınıflı veri setini yükleyip çalıştırın.
- **Beklenen Sonuç:** Classrooms kartında 2 kapasite uyarısı; çalıştırmada çizelge üretilmez (SR-08).

---

### Suite E: Parser Esnek Formatlar, Uyarılar ve Türkçe/Unicode (FR-01 – FR-06)

#### Senaryo 17 — `17_parser_valid_warnings_and_quirks` (Kirli Ama Geçerli Veri & 10 Uyarı)
- **Amaç:** Tek seferde parser'ın tüm tolerans kurallarını (`.txt`, UTF-8 BOM, başlıksız dosya, tek kelimelik başlık uyarısı, CR/LF/CRLF, satır sonu boşlukları, mükerrer kayıtlar, çift/tek/tırnaksız yoklama, `;` ve boşluk ayırıcıları, çok satırlı liste, kapanmamış `]`, başıboş liste) doğrulamak.
- **Adımlar:**
  1. `AllStudents.txt`, `AllCourses.txt`, `AllClassroomsAndTheirCapacities.csv`, `AllAttendanceLists.csv` dosyalarını yükleyin.
  2. Her kartta listelenen uyarıların satır numaralarını ve açıklamalarını inceleyin.
  3. **Generate Schedule** butonunun **aktif** olduğunu görüp çalıştırın.
- **Beklenen Sonuç:**
  - 4 kartın **tamamı `Accepted`** olur (8 öğrenci, 5 ders, 3 sınıf, 4 yoklama bloğu).
  - Toplam **10 adet sarı uyarı (warning)** gösterilir (örn. `"STUDENTS" was read as a heading`, `Duplicate student ID "Std_ID_003"`, `Duplicate classroom "Classroom_02"`, `Student list of CourseCode_04 is not closed with "]"` vb.).
  - `Classroom_02` kapasitesi ilk görülen değer olan **`15`** olarak korunur (satır 4'teki mükerrer `20` yok sayılır).
  - Çizelge 0 ihlal ile oluşur!

#### Senaryo 18 — `18_turkish_unicode_and_special_ids` (Türkçe Karakterler, Özel Kodlar & Export BOM)
- **Amaç:** `Ç, Ğ, İ, Ö, Ş, Ü, ç, ğ, ı, ö, ş, ü`, tire (`-`) ve nokta (`.`) içeren ID'lerin UI, arama, sıralama ve dışa aktarmalarda bozulmadığını doğrulamak.
- **Adımlar:**
  1. 4 dosyayı yükleyip çizelge oluşturun.
  2. **Öğrenciler** ekranında `Çalışkan`, `Şimşek`, `İzmirli`, `ÖĞR-2026-001` aramalarını yapın.
  3. **Dersler** ve **Sınıflar** ekranında `SE-302`, `MÜH_204`, `Amfi_Öğr_1`, `Lab_Çalışma` görünümünü kontrol edin.
  4. **CSV (BOM açık, `;` ayırıcı)**, **Excel (.xlsx)** ve **PDF** olarak dışa aktarın ve Excel/PDF okuyucuda Türkçe karakterlerin bozulmadığını (mojibake olmadığını) doğrulayın!

---

### Suite F: Geçersiz Dosyalar ve Negatif Doğrulama Testleri (NFR-03, FR-06)

> **Kural:** Aşağıdaki tüm durumlarda kart **`Rejected` (Reddedildi)** olmalı, kullanıcıya anlaşılır hata mesajı (mümkünse satır numarasıyla) gösterilmeli, **Generate Schedule devre dışı** kalmalı ve uygulama **asla çökmemelidir (NFR-03)**.

#### Senaryo 19 — `19_invalid_file_basics` (Temel Dosya Redleri — 8 Dosya)
Dosyaları **Students** (07 için **Classrooms**) kartına tek tek sürükleyip bırakın:
1. `01_wrong_extension.xlsx` → `Unsupported file type ".xlsx"...`
2. `02_wrong_extension.json` → `Unsupported file type ".json"...`
3. `03_no_extension` → `Unsupported file type "none"...`
4. `04_empty_0_bytes.csv` → `The file is empty.`
5. `05_only_whitespace.csv` → `The file contains no student IDs.`
6. `06_only_heading_students.csv` → `The file contains no student IDs.`
7. `07_only_heading_classrooms.csv` (Classrooms kartına) → `The file contains no classrooms.`
8. `08_non_utf8_invalid_bytes.csv` → `The file is not UTF-8 text. Save it as UTF-8 and try again.`

#### Senaryo 20 — `20_invalid_category_mismatch` (Yanlış Karta Yanlış Dosya — 4 Kombinasyon)
`20_invalid_category_mismatch/` içindeki dosyaları **kasıtlı olarak yanlış kartlara** atın:
1. **Students** kartına `AllCourses.csv` → *"This looks like the courses file, not the students file."*
2. **Courses** kartına `AllClassroomsAndTheirCapacities.csv` → *"This looks like the classrooms file, not the courses file."*
3. **Classrooms** kartına `AllAttendanceLists.csv` → *"This looks like the attendance lists file, not the classrooms file."*
4. **Attendance** kartına `AllStudents.csv` → *"This looks like the students file, not the attendance lists file."*

#### Senaryo 21 — `21_invalid_syntax_errors` (Satır Numaralı Biçim Hataları — 11 Dosya)
Her dosyayı ilgili kartına yükleyin ve **satır numarasının birebir eşleştiğini** doğrulayın:
- **Students kartı:**
  - `students_space_in_id.csv` → Satır **4**: `Expected a single student ID, found "Std ID 003".`
  - `students_semicolon_in_id.csv` → Satır **3**: `Expected a single student ID, found "Std_ID_002;extra".`
- **Courses kartı:**
  - `courses_comma_in_id.csv` → Satır **3**: `Expected a single course code, found "CourseCode_02,CourseCode_03".`
- **Classrooms kartı:**
  - `classrooms_text_capacity.csv` → Satır **3**: `Capacity of Classroom_02 must be a positive integer, found "forty".`
  - `classrooms_zero_capacity.csv` → Satır **3**: `...found "0".`
  - `classrooms_negative_capacity.csv` → Satır **3**: `...found "-15".`
  - `classrooms_decimal_capacity.csv` → Satır **3**: `...found "40.5".`
  - `classrooms_comma_separator.csv` → Satır **3**: `Expected "classroomId;capacity", found "Classroom_02,40".`
  - `classrooms_three_columns.csv` → Satır **3**: `Expected "classroomId;capacity", found "Classroom_02;40;BuildingA".`
  - `classrooms_empty_id.csv` → Satır **3**: `Expected "classroomId;capacity", found ";40".`
- **Attendance kartı:**
  - `attendance_no_valid_blocks.csv` → `The file contains no course lists.`

#### Senaryo 22 — `22_invalid_cross_references` (Çapraz Dosya Tutarsızlıkları + Replace / Remove)
- **Adım 22A (Bilinmeyen Ders & Öğrenci + Kısaltma):**
  1. `AllStudents.csv`, `AllCourses.csv`, `AllClassroomsAndTheirCapacities.csv` ve `AllAttendanceLists.csv` dosyalarını yükleyin.
  2. **Beklenen:** İlk 3 kart `Accepted`, ancak 4. dosya yüklendiği anda **Attendance** kartı **`Rejected`** olur ve şu 2 hatayı + 1 uyarıyı gösterir:
     - `2 course code(s)... not in the courses file: GHOST_COURSE_01, GHOST_COURSE_02.`
     - `7 student ID(s)... not in the students file: GHOST_STD_01, ..., GHOST_STD_05 and 2 more.`
     - Warning: `CourseCode_03` has no registered students.
     - **Generate Schedule** devre dışıdır!
- **Adım 22B (Düzeltme & Replace Testi — Release Plan 5.7):**
  1. Attendance kartını `AllAttendanceLists_clean.csv` ile değiştirin → 4 kart `Accepted`, **Generate** aktif!
  2. Şimdi **Students** kartını `AllStudents_partial_only_2.csv` ile değiştirin → Students `Accepted (2 records)` olurken **Attendance kartı otomatik `Rejected`** durumuna düşmeli (8 bilinmeyen öğrenci)!
- **Adım 22C (Remove File — Release Plan 5.8):**
  1. Classrooms kartında **Remove file / Dosyayı Kaldır** tıklayın → Kart `Missing` durumuna döner, **Generate** kilitlenir.

---

### Suite G: Gerçekçi Üniversite Ölçeği, Stres, İptal, Timeout ve Backtracking

#### Senaryo 23 — `23_realistic_izmir_uni_medium` (Gerçekçi Çok Fakülteli Üniversite Vitrini)
- **Veri Profili:** 600 öğrenci (15'i sınavsız Erasmus/tez öğrencisi), 42 ders (SE/CE/BUS/LAW bölüm dersleri + 4 dev ortak havuz dersi `ENG_101`, `TUR_101`, `MATH_101`, `HIST_101` + 6 seçmeli), 20 sınıf (20'lik lablardan 120'lik yedek amfilere).
- **Adımlar:**
  1. 4 dosyayı yükleyip `5×4` ile çalıştırın (~2–4 sn sürer).
  2. **Dersler** tablosunda arama/filtreleme/sıralama ve **sayfalama (pagination)** (Ayarlar'dan sayfa boyutunu `15` yapıp test edin!) kontrollerini yapın.
  3. 4 havuz dersinin (`ENG_101`, `TUR_101`, `MATH_101`, `HIST_101`) 2'şer sınıfa bölündüğünü (toplam **46 atama**), `Std_2026_0595` gibi sınavsız öğrencilerin aramada çıktığını doğrulayın.
  4. Bu senaryo üzerinden **Suite I (Export)** testlerini çalıştırın!

#### Senaryo 24 — `24_stress_large_responsive_10s` (UI Akıcılık, Progress, BUSY & Cancel — NFR-02, #26)
- **Veri Profili:** 2400 öğrenci, 120 ders, 12 bölüm, 30 sınıf (kapasite 120), öğrenci başı 4 ders.
- **Adımlar (Release Test Plan 7.1 – 7.6 & 7.8):**
  1. 4 dosyayı yükleyin ve **Generate Schedule** başlatın.
  2. Çalışırken ilerleme çubuğu/mesajının düzenli güncellendiğini gözlemleyin.
  3. Çalışma sürerken pencereyi sürükleyip boyutlandırın → başlıkta *"Yanıt vermiyor / Not responding"* **görünmemelidir**.
  4. Çalışma sürerken **Dashboard**, **Help (Yardım)**, **Ayarlar** sayfalarına geçin ve kaydırın → anında açılmalıdır.
  5. **Import Data** sayfasına dönün → **Generate Schedule** butonunun devre dışı (`BUSY` koruması) olduğunu doğrulayın.
  6. **Cancel / İptal Et** butonuna basın → ~1 saniye içinde *"Cancelled / İptal edildi"* mesajı çıkmalı ve hemen ardından yeni bir çalıştırma başlatılabilmelidir.
  7. *(Opsiyonel)* Bir çalıştırma sürerken uygulamayı tamamen kapatın (`Alt+F4` / `X`) → Görev Yöneticisi'nde yetim Node/Electron worker süreci kalmamalıdır.

#### Senaryo 25 — `25_stress_timeout_60s` (Zaman Aşımı — D-05, Plan 7.7)
- **Veri Profili:** 6000 öğrenci, 300 ders, 30 bölüm, 40 sınıf.
- **Adımlar:**
  1. **Hızlı Timeout Testi:** Önce Ayarlar → Sistem → **Timeout = `5` saniye** yapıp kaydedin, çalıştırın → ~5 sn sonra temiz `TIMEOUT` hatası alın ve uygulamanın çalışmaya devam ettiğini doğrulayın.
  2. **Resmi D-05 Testi:** Ayarlar'ı varsayılan **`60` saniye** yapıp tekrar çalıştırın ve bekleyin → ~60 sn sonra temiz `TIMEOUT` hatası vermeli, ardından `01_smoke_minimal` yüklenip anında çözülebilmelidir.

#### Senaryo 26 — `26_high_backtrack_adversarial` (Yüksek Backtracking / MRV Stres Testi)
- **Amaç:** Sıkı oda kapasiteleri ve örtüşen 4 küme ile çözücüyü gerçek backtracking (`backtrackCount > 0`) yapmaya zorlamak.
- **Adımlar:** 4 dosyayı yükleyip `5×4` ile çalıştırın.
- **Beklenen Sonuç:**
  - `5×5` (1 esnetme: `addSlotPerDay`) döneminde ~50–150 ms içinde, **`backtrackCount > 0`** (doğrulamada `2`) ile ve **0 ihlal** ile çözülür. Dashboard istatistik kartında `Backtracks` sayısının `0`'dan büyük görüntülendiğini teyit edin.

---

## 5. Ek Etkileşimli Fonksiyonel Test Süitleri (Suite H – K)

### Suite H: Uygulama İçi Veri Düzenleyici (Data Editor CRUD & Roundtrip)
`02_happy_path_default_5x4` veya boş başlangıç (sıfırdan manuel veri oluşturma!) üzerinden test edin:
1. **Öğrenci CRUD:** Yeni öğrenci ekle (`Std_NEW_999`), var olanı yeniden adlandır (`Std_ID_001 → Std_RENAMED_001` — yoklama listelerinde de otomatik güncellendiğini doğrula!), bir öğrenciyi sil (yoklamalardan da temizlendiğini doğrula!).
2. **Geçersiz ID Reddi:** Boşluklu ID (`"Std 123"`), boş string, mükerrer ID veya geçersiz kapasite (`0`, `-5`, `10001`) girmeyi dene → anlaşılır hata mesajı dönmeli, mevcut veri bozulmamalı.
3. **Ders & Sınıf CRUD:** Ders ekle/yeniden adlandır/sil; sınıf kapasitesini küçült (örn. 1 yapıp tekrar çalıştır) ve büyüt.
4. **Kayıt Düzenleme (`setCourseStudents` / `setStudentCourses`):** Bir dersin öğrenci listesini değiştir veya bir öğrencinin aldığı dersleri düzenle → çizelgenin eskidikçe (stale) yeni veriye göre yeniden üretildiğini doğrula.
5. **CSV Olarak Dışa Aktar ve Tekrar İçe Aktar (Roundtrip):** Data Editor'daki **"Düzenlenen Verileri CSV Olarak Kaydet"** butonuna basıp yeni bir klasöre kaydet → Uygulamada tüm dosyaları kaldır (`Remove file`) → Az önce kaydettiğin 4 CSV'yi tekrar içe aktar → **0 hata, 0 uyarı, birebir aynı kayıt sayıları** ile kabul edilmeli!

### Suite I: Dışa Aktarma (Export) Kapsam Matrisi (FR-10..FR-13, D2-5, D2-6)
`23_realistic_izmir_uni_medium` (ve Türkçe için `18_turkish_unicode_and_special_ids`) çizelgesi oluşturulduktan sonra:

| Test ID | Kapsam (Scope) | Nereden Tetiklenir | Formatlar | Doğrulanacak İçerik |
|---|---|---|---|---|
| **EX-01** | `Full` (Tam Çizelge) | Dashboard → Tam Çizelgeyi Dışa Aktar | CSV (klasör), XLSX, PDF | `Summary`, `Courses`, `Classrooms`, `Students`, `DailySlots`, `ClassroomRosters` sayfaları/dosyaları tam. |
| **EX-02** | `Rosters` (Yoklama) | Dashboard → Sınıf Yoklama Listeleri | CSV, XLSX, PDF | Her sınav/sınıf için Sıra No, Öğrenci No ve (ayar açıksa) boş **İmza** sütunu var. |
| **EX-03** | `Courses` & tek `Course` | Dersler sayfası & Ders detay çekmecesi | CSV, XLSX, PDF | Bölünmüş ders (`ENG_101`) tüm sınıfları ve öğrenci dağılımıyla eksiksiz. |
| **EX-04** | `Classrooms` & tek `Classroom` | Sınıflar sayfası & Sınıf detay çekmecesi | CSV, XLSX, PDF | Boş sınıflar özet tabloda `0` sınavla görünür, kapasite ve doluluk % doğru. |
| **EX-05** | `Students` & tek `Student` | Öğrenciler sayfası & seçili öğrenci | CSV, XLSX, PDF | Öğrencinin kişisel programı, sınıfı ve koltuk/sıra numarası doğru. |
| **EX-06** | `Daily` (Tüm günler / Tek gün) | Günlük Oturumlar sayfası | CSV, XLSX, PDF | Gün filtresi seçiliyken sadece o gün, tümü seçiliyken tüm günler aktarılır. |
| **EX-07** | **Ayarlar Etkisi** | Ayarlar → Sistem ve Dışa Aktarma | CSV, XLSX, PDF | Kurum Adı & Sınav Dönemi başlığı PDF/Excel'de görünür; CSV ayırıcı `;` yapılınca sütunlar `;` ile ayrılır; İmza sütunu kapatılınca yoklamada çıkmaz; Başlangıç tarihi eklenince `Day 1 (24 Dec 2026)` yazar. |
| **EX-08** | **Kaydetme Diyaloğu İptali** | Herhangi bir Export | CSV / XLSX / PDF | Dosya kaydetme penceresinde **İptal (Cancel)** tıkla → dosya yazılmaz, hata toast'ı çıkmaz! |
| **EX-09** | **Çizelge Yokken Export** | Uygulama yeni açıldığında | — | Export butonları gizli veya devre dışıdır; hata fırlatmaz. |

### Suite J: Ayarlar (Settings) Kalıcılık & Sınır Kontrolleri
1. Ayarlar sayfasında 3 sekmede de (Algoritma öncelik sırasını yukarı/aşağı taşı, özel oturum saati ekle/sil, kurum adını değiştir, dil değiştir) değişiklik yap → **"Kaydedilmemiş değişiklikler var"** rozetinin çıktığını gör → **Kaydet**'e bas.
2. Uygulamayı tamamen kapatıp tekrar aç → tüm ayarların kalıcı olarak korunduğunu doğrula.
3. **Varsayılanlara Sıfırla (T-0 / D-10)** butonuna bas → tüm alanların resmi varsayılanlara döndüğünü doğrula.

### Suite K: UI, Menü, Dil, Çevrimdışı Çalışma ve Demo Mode İzolasyonu
1. **Menü & Kısayollar (#27):** `Alt` tuşu menü çubuğuna odaklanır; `Ctrl+O` → Import Data, `F1` → Yardım (User Guide), **Help → About Exam Scheduler** sürüm ve 6 ekip üyesini gösterir; **File → Exit** temiz kapatır.
2. **Dil Değişimi (TR ↔ EN):** Kenar çubuğundan TR/EN değiştir → tüm başlıklar, durum rozetleri, `Ek oturum 5` / `Extra slot 5` etiketleri, tarih biçimleri ve export başlıkları seçili dile uyar; kapatıp açınca dil tercihi korunur.
3. **Çevrimdışı Çalışma (NFR-05):** Bilgisayarın internetini kesip (Wi-Fi/Ethernet kapat) Import → Generate → Views → Help → Export adımlarının tamamını çalıştır → internet olmadan %100 çalışmalıdır.
4. **Demo Mode İzolasyonu (SR-08, D-06):** *(Sadece dev buildde)* Demo Mode açıldığında bunun demo verisi olduğu açıkça etiketlenmeli, kapatıldığında gerçek veriye temizce dönmelidir (production buildde Demo Mode ve `seat-map` görünmemelidir).

---

## 6. Standart Hata Raporu (Bug Report) Şablonu

Test sırasında beklenen sonuçtan farklı bir davranış yakaladığınızda GitHub Issue olarak şu formatta raporlayın:

```markdown
### Başlık: [QA][Senaryo XX] Kısa ve net hata özeti
- **Önem Derecesi (Severity):** Critical / High / Medium / Low
- **Senaryo Klasörü:** `tmp/qa-scenarios/<klasör_adı>`
- **Ayarlar:** Varsayılan (T-0 / D-10) / <değiştirilen ayarlar>
- **Tekrarlama Adımları (Steps to Reproduce):**
  1. ...
  2. ...
- **Beklenen Sonuç (Expected):** ...
- **Gerçekleşen Sonuç (Actual):** ...
- **Ekran Görüntüsü / Çıktı / Log:** ...
```
