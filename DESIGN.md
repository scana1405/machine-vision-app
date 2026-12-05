# DESIGN.md — Tepsi: Yemekhane Yemek Tanıma ve Olası Alerjen Bilgilendirme Arayüz Sistemi

> **Tasarım Felsefesi:** Bu uygulama bir "yapay zeka şovu" değil, öğrencilerin öğle yemeği sırasında birkaç saniye içinde güvenle okuyabileceği, **sıcak, dingin, editöryel ve gıda güvenliği ciddiyeti taşıyan** bir yemekhane yardımcısıdır.
>
> **Görsel Kimlik Yönü:** *Sıcak Seramik & Editöryel Gıda Güvenliği* — İZÜ yemekhane kültürünün sıcak taş/seramik tonlarını, İsviçre tipografi disiplini ve Avrupa gıda etiketleme netliği ile birleştirir.

---

## 1. Anti-AI-Slop Kuralları (KESİN YASAKLAR)

Kod üreten her agent ve inceleyen her denetçi (`compliance-auditor`), aşağıdaki "AI slop" belirtilerinden **herhangi birini** görürse PR/fazı **doğrudan reddeder**:

| Yasaklanan "AI Slop" Kalıbı | Yerine Kullanılacak Doğru Yaklaşım |
|---|---|
| Mor / indigo / neon mavi gradyanlar (`#6366F1 → #06B6D4`) | Düz, mat, sıcak taş/seramik zemin (`#F7F4EE`) ve Zaim bordo-terakota vurgu (`#8C232A`) |
| "✨ Yapay Zeka ile Analiz Et", robot/yıldız/parıltı ikonları | Sade, dürüst dil: `"Tepsiyi Analiz Et"`; yalnızca `lucide-react-native` 1.75px çizgisel ikonlar |
| Arayüzde emoji kullanımı (`🍲`, `⚠️`, `✅`, `🥛`, `🌾`) | **Sıfır emoji.** Her durum, kategori ve alerjen için tutarlı vektör ikonlar |
| Glassmorphism, neon glow, karanlık uzay/siberpunk tema, tarama lazer ızgarası | Sıcak gündüz ışığında yemekhanede okunabilir, yüksek kontrastlı açık seramik yüzeyler |
| Her şeye aşırı yumuşak büyük gölge (`elevation: 10`, bulanık kartlar) | 1px sıcak hairline kenarlık (`#E4DDD1`) ve minimum, keskin yüzey ayrımı |
| Alerjenler için rastgele gökkuşağı rengi rozetler | Yalnızca 3 anlamlı risk kademesi (Standart Alerjen / Kaynak Farklılığı / Kayıtta Yok) |
| Her karta aynı yuvarlak beyaz kutu + ortalanmış başlık şablonu | Editöryel tipografik hiyerarşi: üst küçük harf kategori kaşı (`eyebrow`), serif yemek başlığı, monospaced güven skoru |
| "Güvenli / Alerjen İçermez" yeşil onay rozeti | **ASLA kullanılmaz!** Yönerge gereği kesin tıbbi güvence verilemez; nötr bilgilendirme dili kullanılır |

---

## 2. Renk Sistemi (`src/theme/colors.ts`)

Tüm metin–zemin kombinasyonları **WCAG AA (≥ 4.5:1)**, alerjen uyarıları **WCAG AAA (≥ 7:1)** kontrastını sağlar.

### 2.1. Yüzey ve Mürekkep Paleti
```ts
export const surfaces = {
  canvas: '#F6F2EA',        // Ana zemin: sıcak keten / porselen taşı
  card: '#FFFDF9',          // Kart yüzeyi: kırık seramik beyazı
  cardSubtle: '#EFE9DD',    // İkincil dolgu: mat taş
  border: '#E2D9C9',        // Standart 1px hairline kenarlık
  borderStrong: '#CBBFA9',  // Seçili / vurgulu kenarlık
  scrim: 'rgba(28, 24, 20, 0.56)', // Modal / kamera overlay karartma
} as const;

export const ink = {
  primary: '#1E1A16',       // Espresso kömür — ana başlıklar ve metin
  secondary: '#574F46',     // Sıcak taş kahvesi — açıklamalar
  muted: '#877D71',         // Yardımcı meta bilgi, kaynak tarihleri
  inverse: '#FFFDF9',       // Koyu zemin / koyu buton üstü metin
} as const;
```

### 2.2. Marka ve Eylem Renkleri
```ts
export const brand = {
  primary: '#8C232A',       // Zaim Bordo-Kil (İZÜ kurumsal kimliğine modern, mat gönderme)
  primaryPressed: '#6F1A20',
  primaryTint: '#F9ECEC',   // Hafif vurgu arka planı
  warmDark: '#26211D',      // Kamera deklanşör çevresi ve yüksek kontrastlı CTA barı
} as const;
```

### 2.3. Üst Kategori Renkleri (Tepsi Sınırlayıcı Kutuları ve Kategori Kaşları)
Birbirinden kolay ayrılan, yemek fotoğrafı üzerinde çiğ görünmeyen 5 mutfak tonu:
```ts
export const categoryColors = {
  corba: { stroke: '#C2591A', bg: '#FDF1E8', text: '#8C3B0B' },          // Terakota
  ana_yemek: { stroke: '#8C232A', bg: '#F9ECEC', text: '#6D181E' },      // Koyu Bordo
  yardimci_yemek: { stroke: '#A67414', bg: '#FBF5E4', text: '#734F09' }, // Safran Toprak
  tatli: { stroke: '#6B3A6E', bg: '#F5ECF6', text: '#4E2651' },          // İncir Moru
  yan_urun: { stroke: '#3B6B4B', bg: '#EBF4EE', text: '#264A32' },       // Adaçayı Yeşili
} as const;
```

### 2.4. Karar Durumu (Model Güveni) ve Alerjen Risk Paleti
Renk körlüğü erişilebilirliği için **renk tek başına kullanılmaz** — her durumun kendine özgü **çizgi stili (düz / kesikli / noktalı)** ve **ikonu** vardır.

```ts
export const decisionColors = {
  CONFIDENT: {
    border: '#2E6A47',
    bg: '#ECF5EF',
    text: '#1F4D32',
    boxDash: undefined,     // Düz çizgi (solid)
  },
  AMBIGUOUS: {
    border: '#B45309',
    bg: '#FEF6E7',
    text: '#7C3606',
    boxDash: [6, 4],        // Kesikli çizgi (dashed)
  },
  UNKNOWN_WITH_CATEGORY: {
    border: '#5E5851',
    bg: '#F0EDE7',
    text: '#3F3A35',
    boxDash: [2, 4],        // Noktalı çizgi (dotted)
  },
  UNKNOWN: {
    border: '#5E5851',
    bg: '#F0EDE7',
    text: '#3F3A35',
    boxDash: [2, 4],
  },
} as const;

export const allergenSeverityColors = {
  /** Reçetedeki standart malzemeden türeyen olası alerjen */
  standard: {
    bg: '#FCECEC',
    border: '#DFB1B1',
    text: '#8F1D1D',
    icon: '#B42323',
  },
  /** Kaynaklar arası tarif farkından (bazı tariflerde var) türeyen olası alerjen */
  source_variant: {
    bg: '#FCF4E2',
    border: '#E5CA8B',
    text: '#7A4B08',
    icon: '#A16207',
  },
  /** Kayıtlı reçetede TGK alerjeni bulunmadı — ASLA yeşil "güvenli" değil, nötr! */
  none_listed: {
    bg: '#EFECE6',
    border: '#D6CFC2',
    text: '#4A443D',
    icon: '#6B6359',
  },
} as const;
```

---

## 3. Tipografi Sistemi (`src/theme/typography.ts`)

Tüm fontlar **eksiksiz Türkçe karakter desteğine (`ç, ğ, ı, İ, ö, ş, ü`)** sahiptir ve Expo Google Fonts ile yerel olarak paketlenir:
- **Editöryel Başlıklar (Yemek Adları, Ekran Başlıkları):** `Lora` (`Lora_600SemiBold`, `Lora_700Bold`)
- **Arayüz ve Gövde Metni:** `Plus Jakarta Sans` (`PlusJakartaSans_400Regular`, `500Medium`, `600SemiBold`, `700Bold`)
- **Sayısal / Teknik Veriler (Güven %, Eşik τ, Süre ms):** `JetBrains Mono` (`JetBrainsMono_500Medium`, `600SemiBold`) — tabular numbers hizalaması için.

| Rol | Font | Boyut / Satır Yüksekliği | Kullanım |
|---|---|---|---|
| `display` | `Lora_700Bold` | `28 / 34` (`-0.4` tracking) | Ana ekran başlığı |
| `dishTitle` | `Lora_600SemiBold` | `22 / 28` (`-0.2` tracking) | Seçili yemek adı (`Mercimek Çorbası`) |
| `sectionTitle` | `PlusJakartaSans_700Bold` | `16 / 22` | Bölüm başlıkları (`İçindekiler`, `Olası Alerjenler`) |
| `eyebrow` | `PlusJakartaSans_700Bold` | `11 / 14` (`+0.9` tracking, UPPERCASE) | Kategori kaşı (`ÇORBA`, `YARDIMCI YEMEK`) |
| `body` | `PlusJakartaSans_400Regular` | `15 / 22` | Açıklamalar, uyarı metinleri |
| `bodyMedium` | `PlusJakartaSans_500Medium` | `14 / 20` | Malzeme etiketleri, liste öğeleri |
| `caption` | `PlusJakartaSans_500Medium` | `12 / 16` | Kaynak adları, erişim tarihleri, yasal not |
| `monoMetric` | `JetBrainsMono_600SemiBold` | `13 / 18` | `%94`, `τ=0.72`, `142 ms` |

---

## 4. Boşluk, Izgara ve Köşe Yarıçapları (`src/theme/tokens.ts`)

- **Temel ızgara birimi:** `4px` (`xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 24`, `2xl: 32`)
- **Ekran yatay kenar boşluğu:** `20px` (rahat, nefes alan kenarlar)
- **Kart iç boşluğu:** `16px`
- **Köşe yarıçapları (abartısız, rafine):**
  - Kartlar: `14px`
  - Tepsi fotoğrafı çerçevesi: `16px`
  - Yemek kırpılmış küçük görselleri (thumbnail): `10px`
  - Butonlar: `12px`
  - Alerjen & kategori rozetleri (pill değil, hafif yuvarlatılmış etiket): `8px`
- **Minimum dokunma alanı (Touch Target):** Tüm etkileşimli öğeler en az `44×44px`.

---

## 5. Ekran Tasarımları ve Kullanıcı Akışları

### Ekran 1: Ana Ekran (`HomeScreen`)
- **Üst Bar:** Sol üstte sade tipografik marka (`Tepsi` — `Lora_700Bold`) + altında küçük alt başlık (`İZÜ Yemekhane · Reçete Tabanlı Alerjen Rehberi`). Sağ üstte yalnızca 2 sade ikon butonu: `BookOpen` (Reçete & TGK Rehberi) ve `SlidersHorizontal` (Model & Ayarlar).
- **Merkez Eylem Alanı (Hero Card):**
  - Editöryel bir tepsi illüstrasyonu veya temiz geometrik tepsi diyagramı (SVG, `react-native-svg` ile sade çizgisel 4 bölmeli yemekhane tepsisi — kesinlikle stok fotoğraf veya AI görseli değil!).
  - Net birincil CTA: **`Tepsiyi Fotoğrafla`** (Zaim bordo `#8C232A`, kamera ikonu, 54px yükseklik).
  - Net ikincil CTA: **`Galeriden Tepsi Seç`** (Kenarlıklı `#FFFDF9`, galeri ikonu, 48px yükseklik).
- **Çekim İpucu Şeridi (Yönerge Veri Seti #7 ile birebir uyumlu):**
  - İnce taş rengi bilgi kutusu: *"En doğru ayrıştırma için tepsinin tamamı görünecek şekilde, tepeden veya en fazla 45° açı ile çekiniz."*
- **Hızlı Demo / Test Şeridi (Mock mod aktifken görünür):**
  - Geliştirme ve ders sunumu için 4 hazır senaryoyu tek dokunuşla açan kompakt yatay şerit:
    1. `Standart Tepsi` (4 kesin yemek)
    2. `Kararsız / Benzer` (Pirinç vs Şehriyeli Pilav + Mercimek vs Ezogelin)
    3. `Tanınmayan Yemek` (Çorba — Yemek tanınamadı)
    4. `Tarif Farklılığı` (Kaynaklar arası un/gluten farkı)
- **Alt Bilgi (Son Taramalar):** Yerel geçmiş (varsa son 3 analiz kartı — tarih, tespit edilen yemek sayısı).

### Ekran 2: Kamera Çekim Ekranı (`CameraScreen`)
- Tam ekran kamera önizlemesi (`expo-camera`).
- **Tepsi Çerçeveleme Kılavuzu:** Ekranın ortasında ince köşe parantezleri (4:3 / 3:2 tepsi oranı) — kullanıcıya tepsiyi tam kadraja alma rehberi verir.
- **Üst Bilgi Hapı (Yarı saydam koyu kömür `#1E1A16CC`):** `"Tepsinin tamamını kadraja alın · Tepeden veya ≤45°"` (İsteğe bağlı: `expo-sensors` ivmeölçer ile cihaz açısı >50° olursa nazikçe `"Kamerayı biraz daha dik tutun"` uyarısı verir).
- **Alt Kontrol Çubuğu:** Sol: Galeri kısayolu · Orta: Hissedilir dokunsal geri bildirimli (`expo-haptics`) büyük seramik-beyaz deklanşör · Sağ: Flaş aç/kapa.

### Ekran 3: Analiz Aşaması (`AnalyzingOverlay / Screen`)
- Çekilen fotoğraf hemen ekranda kalır (siyah boş yükleme ekranı ASLA gösterilmez).
- Fotoğrafın üzerinde abartısız, tek bir sıcak ince tarama çizgisi animasyonu (`react-native-reanimated`).
- Altta şeffaf 3 adımlı ilerleme listesi (modelin ne yaptığını kullanıcıya ve jüriye görünür kılar):
  1. `Tepsideki yemek bölgeleri ayrıştırılıyor...`
  2. `Üst kategori ve yemek sınıfları belirleniyor...`
  3. `Reçete veritabanı ve TGK alerjenleri eşleştiriliyor...`
- İptal butonu (`AbortController` ile REST çağrısını temizce iptal eder).

### Ekran 4: Analiz Sonuçları Ekranı (`ResultsScreen`) — İMZA EKRAN
PDF sayfa 1'deki örnek görselin mantığını koruyarak modern, etkileşimli ve 4 karar durumunu eksiksiz yöneten yapı:

#### A. Etkileşimli Tepsi Görseli (Üst Bölüm)
- Tepsi fotoğrafı `aspectRatio` korunarak tam genişlikte görünür.
- Üzerinde `react-native-svg` ile çizilmiş **tıklanabilir sınırlayıcı kutular**:
  - `CONFIDENT`: Kategori renginde **düz (solid) 2px** çerçeve + üst sol köşede kompakt etiket (`1 · Çorba · %96`).
  - `AMBIGUOUS`: Kehribar renginde **kesikli (dashed) 2px** çerçeve + etiket (`3 · 2 Olası Yemek`).
  - `UNKNOWN_WITH_CATEGORY` / `UNKNOWN`: Taş gri **noktalı (dotted) 2px** çerçeve + etiket (`2 · Çorba?`).
- **Etkileşim:** Kullanıcı fotoğraftaki herhangi bir tabağa dokunduğunda o kutu vurgulanır, diğerleri hafifçe soluklaşır (`opacity: 0.45`), aşağıdaki şerit otomatik kayar ve detay paneli o yemeğe geçer.
- Sağ üst köşede küçük `Eye` / `EyeOff` butonu ile kutular gizlenip temiz fotoğraf incelenebilir.

#### B. Tepsi Geneli Olası Alerjen Özeti (Kompakt Şerit)
- Tepsideki tüm kesin ve kararsız yemeklerden türetilen **birleşik olası alerjenler** tek satırda özetlenir.
- Yanında zorunlu kaynak etiketi: **`Reçete veritabanından türetildi`** (dokununca kısa açıklama modalı açılır: *"Alerjenler görüntüden doğrudan tespit edilmemiştir..."*).

#### C. Kırpılmış Yemek Kartları Şeridi (Yatay Scroll)
- Her tespit edilen bölge için **bölge bbox koordinatlarına göre kırpılmış gerçek yemek önizlemesi** (`Image` crop / `expo-image-manipulator` ile gerçek kesit veya hassas CSS/clip kırpma).
- Kart içeriği: Kırpılmış görsel + Üst kategori kaşı + Yemek adı (veya `"Belirsiz"` / `"2 Aday"`) + Güven skoru (`%94` monospaced) + alerjen sayısı göstergesi.
- Seçili kartın kenarlığı `brand.primary` (2px) olur.

#### D. Seçili Yemek Detay Paneli — 4 Ayrı UX Durumu

1. **Durum 1: `CONFIDENT` (Kesinleşmiş Eşleşme)**
   - **Başlık satırı:** Kategori kaşı (`TATLI`) + Serif yemek adı (`Sütlaç`) + Sağda monospaced güven göstergesi (`%98`).
   - **Alerjen Bölümü (En üstte — sağlık önceliği):**
     - **Standart Reçete Alerjenleri:** Kırmızı-pas (`standard`) kartlar — her birinde TGK alerjen adı + hangi malzemeden geldiği (`Süt ve süt ürünleri · Kaynak malzeme: Süt`).
     - **Kaynak Farklılığı / Olası Alerjenler (varsa):** Kehribar (`source_variant`) kart — örn. `"Gluten (Değişken) — İncelenen kaynaklardan birinde kıvam için buğday unu kullanılmaktadır."`
     - **Kayıtlı Reçetede Alerjen Yoksa:** Nötr taş (`none_listed`) bilgi kutusu — **KESİNLİKLE "Alerjen içermez" yazmaz!** Sabit metin: *"Kayıtlı temel reçetede TGK alerjen eşleşmesi bulunmadı. Bu bilgi kesin güvence değildir; çapraz bulaşma ve mutfak farkları için yemekhane personeline danışınız."*
   - **İçindekiler Bölümü:** Temel malzemeler sade etiketler halinde; alerjen tetikleyen malzemelerin yanında ince bir işaret noktası, değişken (bazı tariflerde olan) malzemelerde `(değişken)` notu yer alır.
   - **Reçete Kaynakları Akordeonu (Açılır Panel):** Yönerge Reçete #3 gereği incelenen **en az 2 kaynak**, tıklanabilir kaynak adı, erişim tarihi ve kaynaklar arası fark notu.

2. **Durum 2: `AMBIGUOUS` (Görsel Benzerlik / Çoklu Aday — Yönerge #10)**
   - **Kehribar Uyarı Başlığı:** *"Görsel Benzerlik — Kesin Sonuç Değildir. Model aşağıdaki iki yemek arasında kararsız kaldı."*
   - **Yan Yana Aday Kartları (2 sütun):**
     - Sol kart: `Pirinç Pilavı` · `%48` · Kendi alerjen özeti (`Süt (Tereyağı)`)
     - Sağ kart: `Şehriyeli Pilav` · `%44` · Kendi alerjen özeti (`Gluten (Arpa şehriye)`, `Süt (Tereyağı)`)
   - **Birleşik Olası Alerjen Uyarısı (Union Banner):** Her iki olasılık birleştirilerek gösterilir ve her alerjenin hangi adaydan geldiği açıkça etiketlenir (örn. `Gluten → Şehriyeli Pilav olasılığından`).
   - Kullanıcı iki adaydan birine dokunarak o adayın tam içindekiler ve ≥2 kaynağını inceleyebilir (ancak uygulama asla birini "kesin sonuç" olarak kilitlemez).

3. **Durum 3: `UNKNOWN_WITH_CATEGORY` (Üst Kategori Biliniyor, Yemek Tanınamadı — Yönerge #9 & Reçete #8)**
   - **Başlık:** `Çorba — Yemek tanınamadı` (Üst kategori gösterilir, alt sınıf zorla atanmaz).
   - **Alerjen Bölümü:** **ALERJEN LİSTESİ GÖSTERİLMEZ.**
   - **Zorunlu Yönlendirme Kartı:**
     - İkon: `HelpCircle` / `ShieldAlert` (nötr taş ton)
     - Başlık: `"Alerjen Bilgisi Üretilemedi"`
     - Metin: *"Bu yemek kayıtlı sınıflar arasında yeterli güvenle tanımlanamadı (üst kategori: Çorba). Güvenliğiniz için tahmin yürütülmemiştir; lütfen tüketmeden önce yemekhane personeline danışınız."*

4. **Durum 4: `UNKNOWN` (Tamamen Tanınamadı)**
   - **Başlık:** `Yemek Tanınamadı / Belirsiz`
   - Üst kategori eşiği dahi geçilemediği belirtilir, alerjen üretilmez, yemekhane personeline danışma ve daha net açıdan yeniden fotoğraf çekme önerisi sunulur.

#### E. Kalıcı Bilgilendirme Alt Notu (Her Sonuç Ekranında Zorunlu — Yönerge #8 & Reçete #4–#5)
> *"Bu ekrandaki alerjen uyarıları görüntüden doğrudan tespit edilmemiştir; tanınan yemeğin kaynaklı reçete veritabanı ile eşleştirilmesiyle üretilen bilgilendirme amaçlı uyarılardır. Yemekhane reçeteleri ve çapraz bulaşma riski değişebileceğinden kesin tıbbi güvence niteliği taşımaz."*

### Ekran 5: Reçete & TGK Alerjen Rehberi (`CatalogScreen`)
- 2 sekmeli temiz editöryel dizin:
  - **Sekme 1 — Yemekler & Reçeteler:** Üst kategori filtreleri (`Tümü`, `Çorba`, `Ana Yemek`, `Yardımcı Yemek`, `Tatlı`, `Yan Ürün`), her yemeğin malzemeleri, türetilen alerjenleri, benzer yemek çifti notu ve ≥2 doğrulanabilir kaynağı (URL + erişim tarihi).
  - **Sekme 2 — TGK 14 Alerjen Grubu:** Türk Gıda Kodeksi Ek-1'deki 14 alerjen grubunun numaralı, açıklamalı referans listesi.

### Ekran 6: Model Bağlantısı & Ayarlar (`SettingsScreen`)
- **Çıkarım Motoru Seçimi:** Segmented control: `Mock (Demo)` | `REST API` | `On-Device (Yakında)`.
- **REST API Yapılandırması:** Sunucu URL alanı (`http://192.168.x.x:8000`) + `Bağlantıyı Test Et` (`/v1/health`) butonu + durum göstergesi (bağlı model adı ve versiyonu).
- **Karar Eşikleri Denetçisi (Yönerge #11 — Rapor & Demo Şeffaflığı):**
  - `Üst Kategori Eşiği (τ_cat)` — varsayılan `0.65`
  - `Yemek Kesinlik Eşiği (τ_dish)` — varsayılan `0.72`
  - `Kararsızlık Marjı (δ_ambig)` — varsayılan `0.15`
  - Tek tıkla `"Varsayılanlara Sıfırla"` butonu.
- **Akademik Şeffaflık Bilgisi:** Sistemin LLM kullanmadığını, yalnızca bilgisayarlı görü + ilişkisel reçete veritabanı kullandığını belirten kısa teknik künye.

---

## 6. Zorunlu Metin ve Dil Kuralları (Safety Copywriting)

1. **ASLA yazılmayacak ifadeler:**
   - `"Alerjen içermez"` / `"Güvenle yiyebilirsiniz"` / `"Alerjensiz"`
   - `"Fotoğrafta gluten tespit edildi"` / `"Görüntüde süt bulundu"`
   - `"Yapay zeka kesin olarak doğruladı"`
2. **HER ZAMAN kullanılacak doğru ifadeler:**
   - `"Reçete eşleştirmesine göre olası alerjenler"`
   - `"Bazı tarif kaynaklarında yer alan değişken alerjen"`
   - `"Kayıtlı temel reçetede TGK alerjeni eşleşmedi (kesin güvence değildir)"`
   - `"Yemek tanınamadı — alerjen bilgisi üretilmedi, yemekhane personeline danışınız"`

---

## 7. Hareket ve Mikro-Etkileşim Dili

- Süreler kısa ve doğal: `180ms–260ms`, `Easing.out(Easing.cubic)`. Zıplayan/abartılı yay animasyonları kullanılmaz.
- Dokunsal geri bildirim (`expo-haptics`):
  - Deklanşör basımında: `ImpactFeedbackStyle.Medium`
  - Tepsi üzerindeki bir yemeğe dokunmada: `SelectionAsync`
  - Analiz tamamlandığında: `NotificationFeedbackType.Success` (veya tamamen tanınmadıysa `Warning`).
