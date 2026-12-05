# ARCHITECTURE_CONTRACT.md — Model Entegrasyon Sözleşmesi ve Veritabanı Şeması

> **Amaç:** Bu belge, **YAM Makine Görmesi Projesi (Yemek Tanıma ve Olası Alerjen Tespiti)** kapsamında mobil uygulama ile henüz eğitilmemiş olan makine görmesi modeli arasındaki **değişmez arayüz sözleşmesini (contract)**, belirsizlik/kararsızlık karar mantığını ve ilişkisel reçete–alerjen veritabanı şemasını tanımlar.
>
> Mobil uygulama bu sözleşmeye göre geliştirildiğinde, ML ekibi modeli (YOLO / DETR / R-CNN / iki aşamalı sınıflandırıcı vb.) tamamladığında **tek bir adapter veya URL değişikliği ile** sisteme doğrudan bağlanabilecektir.

---

## 1. Mimari Prensipler ve Akademik Kısıtlar

1. **Modüler Adapter (Strategy) Mimarisi:** UI ve iş mantığı, tahminin Mock veriden mi, FastAPI sunucusundan mı yoksa cihaz içi (TFLite/ONNX) modelden mi geldiğini **bilmez**. Tüm kaynaklar `InferenceEngine` arayüzünü uygular.
2. **LLM Yasağı (Kritik Kural):** Proje yönergesi (Kurallar ve Etik İlkeler #5) gereği yemek tanıma, segmentasyon veya alerjen çıkarımı için **hiçbir LLM veya Vision LLM API'si** (OpenAI, Claude, Gemini Vision vb.) kullanılamaz.
3. **Alerjen Türetme Sınırı (Kritik Kural):** Model çıktısı **asla alerjen alanı içermez**. Model yalnızca görsel bölgeleri (`bbox`), üst kategori olasılıklarını ve alt sınıf olasılıklarını döndürür. Alerjen bilgisi **yalnızca** mobil taraftaki (veya paylaşılabilen) reçete–içerik–alerjen veritabanı eşleştirmesiyle üretilir (Beklenen Özellikler #8).
4. **Sıfır Zorunlu Atama & Belirsizlik Şeffaflığı:** Model güveni düşükse `UNKNOWN` veya `UNKNOWN_WITH_CATEGORY`, görsel olarak benzer iki sınıf arasında kararsızsa `AMBIGUOUS` durumu üretilir. Karar eşikleri (`τ_cat`, `τ_dish`, `δ_ambig`) şeffaf, yapılandırılabilir ve raporda belgelenebilir olmalıdır (Beklenen Özellikler #9, #10, #11).

---

## 2. Sistem Veri Akışı (End-to-End Pipeline)

```text
[Kamera / Galeri Fotoğrafı]
        │
        ▼
[ImagePreprocessor] (Yeniden boyutlandırma / EXIF oryantasyon düzeltme / JPEG sıkıştırma)
        │
        ▼
[InferenceEngine (Adapter)]
   ├── MockInferenceAdapter      (Şimdi aktif — 4 akademik demo senaryosu)
   ├── RestApiInferenceAdapter   (FastAPI / PyTorch / YOLO sunucusuna hazır)
   └── OnDeviceInferenceAdapter  (İsteğe bağlı TFLite / ONNX Runtime genişletme yuvası)
        │
        ▼  RawTrayInferenceResponse (Zod ile runtime doğrulanır)
[DecisionPolicyEngine] (Deterministik karar katmanı — eşikler burada uygulanır)
   ├── CONFIDENT             (p1 ≥ τ_dish ve p1 - p2 ≥ δ_ambig ve sınıf ≠ "diger")
   ├── AMBIGUOUS             (p1 ≥ τ_ambig_min ve p1 - p2 < δ_ambig — top-2 aday birlikte)
   ├── UNKNOWN_WITH_CATEGORY (alt sınıf belirsiz/diğer, ancak üst kategori ≥ τ_cat)
   └── UNKNOWN               (üst kategori dahi < τ_cat)
        │
        ▼  EvaluatedRegion[]
[AllergenResolverService] (İlişkisel Reçete + TGK 14 Alerjen Veritabanı)
   ├── CONFIDENT             → Reçete eşleşmesi + Standart Alerjenler + Kaynak Farklılığı Alerjenleri
   ├── AMBIGUOUS             → Her aday için ayrı reçete + Birleşik (Union) Olası Alerjen Özeti
   └── UNKNOWN(_WITH_CAT)    → BOŞ alerjen listesi + Zorunlu "Yemekhane personeline danışınız" uyarısı
        │
        ▼  TrayAnalysisResult
[UI: Etkileşimli Tepsi Kanvası + Kırpılmış Kartlar + 4 Durumlu Detay Paneli]
```

---

## 3. Hiyerarşik Taksonomi ve Kanonik Kimlikler (IDs)

Yönerge gereği üst kategoriler **sabit 5 sınıf**, alt sınıflar ise İZÜ aylık yemekhane menüsünden seçilecek **en az 3 üst kategori × en az 3 alt sınıf (≥9 alt sınıf)** + **`diger`** sınıfından oluşur.

### 3.1. Üst Kategoriler (`UpperCategoryId`)

| Kanonik ID | Türkçe Etiket | Renk Rolü (`DESIGN.md`) |
|---|---|---|
| `corba` | Çorba | Terracotta Amber (`#C2591A`) |
| `ana_yemek` | Ana Yemek | Deep Burgundy (`#8E2430`) |
| `yardimci_yemek` | Yardımcı Yemek | Safran Toprak (`#A67414`) |
| `tatli` | Tatlı | İncir Moru (`#6B3A6E`) |
| `yan_urun` | Yan Ürün | Adaçayı Yeşili (`#3B6B4B`) |

### 3.2. Başlangıç (Seed) Alt Sınıfları (Veri Odaklı — Değiştirilebilir)

Uygulama alt sınıfları **kod içine gömmez (hardcode etmez)**; `src/data/dishes.json` dosyasından dinamik okur. ML ekibi kendi kesin 9+ sınıfını belirlediğinde yalnızca JSON veri dosyaları güncellenir.

Başlangıç seed seti (4 üst kategori, 12 alt sınıf + `diger`, **3 görsel olarak benzer çift** içerir):
- **Çorba (`corba`):** `mercimek_corbasi`, `ezogelin_corbasi` *(benzer çift #1)*, `yayla_corbasi`
- **Ana Yemek (`ana_yemek`):** `etli_nohut`, `kuru_fasulye` *(benzer çift #2)*, `tavuk_sote`
- **Yardımcı Yemek (`yardimci_yemek`):** `pirinc_pilavi`, `sehriyeli_pilav` *(benzer çift #3 — gluten farkı!)*, `bulgur_pilavi`
- **Tatlı (`tatli`):** `sutlac`, `kazandibi`, `baklava`
- **Özel Alt Sınıf:** `diger` (Seçilen alt sınıflar dışındaki yemekler için — yönerge Veri Seti Kuralı #6)

---

## 4. Model Çıktı Sözleşmesi (TypeScript & JSON Schema)

### 4.1. Normalize Koordinat Sistemi

Tüm sınırlayıcı kutular (`BoundingBox`) görüntü boyutundan bağımsız olarak **`[0.0, 1.0]` normalize koordinatları** ile iletilir. Böylece farklı telefon çözünürlükleri, EXIF döndürmeleri ve ön-işleme yeniden boyutlandırmalarında kayma olmaz.

```ts
export interface NormalizedBoundingBox {
  /** Sol üst köşe X oranı [0.0, 1.0] */
  x: number;
  /** Sol üst köşe Y oranı [0.0, 1.0] */
  y: number;
  /** Kutu genişlik oranı (0.0, 1.0] */
  width: number;
  /** Kutu yükseklik oranı (0.0, 1.0] */
  height: number;
}
```

### 4.2. Ham Model Yanıtı (`RawTrayInferenceResponse`)

Hem Mock Adapter, hem REST API hem de gelecekteki On-Device Adapter **tam olarak bu yapıyı** döndürür (Zod ile doğrulanır):

```ts
export type UpperCategoryId =
  | 'corba'
  | 'ana_yemek'
  | 'yardimci_yemek'
  | 'tatli'
  | 'yan_urun';

export interface CategoryPrediction {
  categoryId: UpperCategoryId;
  /** [0.0, 1.0] arası olasılık / güven skoru */
  confidence: number;
}

export interface DishPrediction {
  /** dishes.json içindeki kanonik ID veya 'diger' */
  dishId: string;
  /** [0.0, 1.0] arası olasılık / güven skoru */
  confidence: number;
}

export interface RawDetectedRegion {
  /** Tepsi içindeki benzersiz bölge kimliği (örn. "reg_1") */
  regionId: string;
  bbox: NormalizedBoundingBox;
  /** Nesne/bölge tespit güven skoru (YOLO objectness/box score) [0.0, 1.0] */
  detectionConfidence: number;
  /** En yüksek olasılıklı üst kategori tahminleri (azalan sırada, en az top-2) */
  categoryPredictions: CategoryPrediction[];
  /** İlgili kategori altındaki yemek tahminleri (azalan sırada, en az top-3) */
  dishPredictions: DishPrediction[];
}

export interface RawTrayInferenceResponse {
  /** Sözleşme versiyonu — uyumsuzluk kontrolü için */
  schemaVersion: '1.0.0';
  /** Model tanımlayıcısı (örn. "mock-v1", "yolov11s-hier-v2") */
  modelName: string;
  modelVersion: string;
  /** Çıkarım süresi (milisaniye) */
  inferenceTimeMs: number;
  /** Analiz edilen görselin piksel boyutları */
  imageDimensions: {
    width: number;
    height: number;
  };
  /** Tepside ayrıştırılan yemek bölgeleri */
  regions: RawDetectedRegion[];
}
```

---

## 5. REST API Sözleşmesi (FastAPI / Python Model Sunucusu İçin Hazır)

Model hazır olduğunda Python tarafında (ör. FastAPI + Ultralytics YOLO / PyTorch) aşağıdaki 3 endpoint uygulanacaktır. Mobil uygulamadaki `RestApiInferenceAdapter` bu endpoint'lerle doğrudan konuşacak şekilde yazılır.

### 5.1. `GET /v1/health`
Sunucu bağlantısını ve modelin belleğe yüklü olduğunu doğrular (Ayarlar ekranındaki "Bağlantıyı Test Et" butonu için).

```json
{
  "status": "ok",
  "modelLoaded": true,
  "modelName": "izu-tray-yolo11-hier",
  "modelVersion": "1.0.0",
  "schemaVersion": "1.0.0"
}
```

### 5.2. `GET /v1/model-info`
Modelin desteklediği sınıfları ve önerdiği varsayılan güven eşiklerini döner (rapor/demo uyumu için).

```json
{
  "modelName": "izu-tray-yolo11-hier",
  "modelVersion": "1.0.0",
  "supportedCategories": ["corba", "ana_yemek", "yardimci_yemek", "tatli", "yan_urun"],
  "supportedDishIds": [
    "mercimek_corbasi", "ezogelin_corbasi", "yayla_corbasi",
    "etli_nohut", "kuru_fasulye", "tavuk_sote",
    "pirinc_pilavi", "sehriyeli_pilav", "bulgur_pilavi",
    "sutlac", "kazandibi", "baklava"
  ],
  "recommendedThresholds": {
    "detectionMin": 0.45,
    "categoryMin": 0.65,
    "dishConfidentMin": 0.72,
    "ambiguityMinTop1": 0.38,
    "ambiguityMinTop2": 0.25,
    "ambiguityMaxMargin": 0.15
  }
}
```

### 5.3. `POST /v1/analyze-tray`
- **Content-Type:** `multipart/form-data`
- **Form Alanları:**
  - `image`: JPEG/PNG dosya (`image/jpeg`, önerilen max kenar 1280px)
  - `include_debug` (opsiyonel, boolean): ek tanılama bilgisi
- **Timeout:** 15 saniye (AbortController ile iptal edilebilir)
- **Başarılı Yanıt (`200 OK`):** `RawTrayInferenceResponse` JSON gövdesi.
- **Hata Yanıtı (`4xx / 5xx`):**
```json
{
  "error": {
    "code": "IMAGE_TOO_BLURRY | INVALID_IMAGE | MODEL_NOT_READY | INTERNAL_ERROR",
    "message": "İnsan tarafından okunabilir Türkçe hata açıklaması"
  }
}
```

---

## 6. Karar Politikası Motoru (`DecisionPolicyEngine`)

Ham olasılıklar **deterministik ve test edilebilir** bir saf fonksiyon (`evaluateRegion`) ile 4 kullanıcı durumundan birine çevrilir. Eşikler `ThresholdConfig` içinde saklanır ve Ayarlar ekranından görüntülenebilir / ayarlanabilir.

### 6.1. Varsayılan Eşik Konfigürasyonu (`ThresholdConfig`)

```ts
export interface ThresholdConfig {
  /** Bölge tespiti minimum güven eşiği — altı gürültü olarak elenir */
  detectionMin: number;        // Varsayılan: 0.45
  /** Üst kategori kabul eşiği (τ_cat) */
  categoryMin: number;         // Varsayılan: 0.65
  /** Tekil kesin yemek kararı için top-1 eşiği (τ_dish) */
  dishConfidentMin: number;    // Varsayılan: 0.72
  /** Kararsızlık (top-2) değerlendirmesi için top-1 alt sınırı */
  ambiguityMinTop1: number;    // Varsayılan: 0.38
  /** Kararsızlık için ikinci adayın minimum olasılığı */
  ambiguityMinTop2: number;    // Varsayılan: 0.25
  /** |p1 - p2| < δ_ambig ise model kararsız sayılır */
  ambiguityMaxMargin: number;  // Varsayılan: 0.15
}
```

### 6.2. Kesin Karar Kuralları (Sıralı Değerlendirme)

Bir bölge için üst kategori en iyi tahmini `(c1, pc1)` ve alt sınıf en iyi iki tahmini `(d1, p1)`, `(d2, p2)` olsun (`diger` hariç adaylar ve `diger` olasılığı ayrı kontrol edilir):

1. **Gürültü Filtresi:** `detectionConfidence < detectionMin` ise bölge elenir.
2. **Üst Kategori Bilinmiyor (`UNKNOWN`):**
   - `pc1 < categoryMin` ise:
   - Durum = `UNKNOWN`, `upperCategory = null`, `candidates = []`.
   - Alerjen çıktısı = **ÜRETİLMEZ**. Kullanıcı yemekhane personeline yönlendirilir.
3. **`diger` Sınıfı Baskın veya Alt Sınıf Güveni Çok Düşük (`UNKNOWN_WITH_CATEGORY`):**
   - `d1 === 'diger'` (ve `p1 >= ambiguityMinTop1`) **VEYA** en iyi bilinen alt sınıfın skoru `< ambiguityMinTop1` ise:
   - Durum = `UNKNOWN_WITH_CATEGORY`, `upperCategory = c1`, `candidates = []`.
   - Gösterim örneği: `"Çorba — Yemek tanınamadı"` (Yönerge #9).
   - Alerjen çıktısı = **ÜRETİLMEZ**. Kullanıcı yemekhane personeline yönlendirilir (Reçete Kuralı #8).
4. **Görsel Benzerlik / Kararsızlık (`AMBIGUOUS`):**
   - Top-1 ve Top-2 bilinen alt sınıflarsa (`d1 !== 'diger'`, `d2 !== 'diger'`), ve:
     - `p1 >= ambiguityMinTop1` VE `p2 >= ambiguityMinTop2` VE `(p1 - p2) < ambiguityMaxMargin`
     - **VEYA** `p1 < dishConfidentMin` VE `p2 >= ambiguityMinTop2` (kesin eşiği geçemedi ama güçlü ikinci aday var)
   - Durum = `AMBIGUOUS`, `upperCategory = c1`, `candidates = [d1, d2]`.
   - UI hem `d1` hem `d2` yemeklerini, güven skorlarını, reçetelerini ve **ikisinin birleşik alerjen uyarılarını** (hangi alerjenin hangi adaydan geldiğini belirterek) birlikte gösterir (Yönerge #10).
5. **Tekil Yemek Belirsiz (Düşük Güven, Tek Aday):**
   - `p1 < dishConfidentMin` ve güçlü bir `d2` yoksa:
   - Durum = `UNKNOWN_WITH_CATEGORY` (zorunlu sınıfa atama yapılmaz!).
6. **Kesinleşmiş Eşleşme (`CONFIDENT`):**
   - `pc1 >= categoryMin`, `d1 !== 'diger'`, `p1 >= dishConfidentMin`, ve `(p1 - p2) >= ambiguityMaxMargin`:
   - Durum = `CONFIDENT`, `upperCategory = c1`, `candidates = [d1]`.
7. **Veritabanı ve Hiyerarşi Uzlaştırması (`reconcileWithDatabase`, karar sonrası):**
   - `CONFIDENT` / `AMBIGUOUS` bölgedeki herhangi bir aday `dishes.json`'da yoksa → `UNKNOWN_WITH_CATEGORY` (`reasonCode = DISH_NOT_IN_DATABASE`).
   - Herhangi bir adayın veritabanı kategorisi `c1` ile çelişiyorsa (ör. üst kategori `corba`, aday `sutlac`) → `UNKNOWN_WITH_CATEGORY` (`reasonCode = CATEGORY_DISH_MISMATCH`). Çelişkili model çıktısında zorunlu atama yapılmaz.

> **Aday Tanımı:** Kural 4'teki `d1`, `d2` her zaman `diger` dışındaki bilinen adayların azalan sıradaki ilk ikisidir; `diger` olasılığı yalnızca Kural 3'te değerlendirilir. Kayan nokta karşılaştırmaları `EPS = 1e-9` toleransıyla yapılır (`p1 - p2 = 0.15` tam eşikte `≥` sayılır).

> **Değişmez Güvenlik Kuralı (Invariant):** `UNKNOWN` ve `UNKNOWN_WITH_CATEGORY` durumlarında `AllergenResolverService` **asla** alerjen listesi üretmez (`allergens: []`, `requiresStaffConsultation: true`). Birim testleri bu kuralı kesinlikle doğrulayacaktır.

---

## 7. İlişkisel Reçete ve Alerjen Veritabanı Şeması (`src/data/`)

Yönerge (Reçete ve Alerjen Veritabanı #1–#8) gereği içerik–alerjen eşleştirmesi ayrı ve düzenli tablo yapısında tutulur. Tüm tablolar `src/data/` altında normalize JSON dosyaları olarak saklanır (hem uygulama içinde sıfır kurulumla çevrimdışı çalışır hem de rapor/arşiv tesliminde doğrudan incelenebilir).

### 7.1. Tablo 1: `src/data/allergenGroups.json` (Türk Gıda Kodeksi 14 Alerjen Grubu)

Türk Gıda Kodeksi Gıda Etiketleme ve Tüketicileri Bilgilendirme Yönetmeliği Ek-1 listesi:

```ts
export interface AllergenGroup {
  id:
    | 'gluten'
    | 'crustaceans'
    | 'eggs'
    | 'fish'
    | 'peanuts'
    | 'soybeans'
    | 'milk'
    | 'tree_nuts'
    | 'celery'
    | 'mustard'
    | 'sesame'
    | 'sulphites'
    | 'lupin'
    | 'molluscs';
  tgkCode: number;        // 1..14
  nameTr: string;         // Örn. "Gluten içeren tahıllar"
  shortNameTr: string;    // Örn. "Gluten"
  descriptionTr: string;  // Örn. "Buğday, çavdar, arpa, yulaf ve türevleri"
  iconName: string;       // Lucide ikon adı (emoji YASAK)
}
```

### 7.2. Tablo 2: `src/data/ingredients.json` (Malzemeler)

```ts
export interface Ingredient {
  id: string;             // Örn. "bugday_unu", "tereyagi", "arpa_sehriye", "kirmizi_mercimek"
  nameTr: string;         // Örn. "Buğday unu"
  categoryTr: string;     // Örn. "Tahıl", "Süt Ürünü", "Bakliyat", "Sebze", "Baharat"
}
```

### 7.3. Tablo 3: `src/data/ingredientAllergens.json` (İçerik–Alerjen Eşleştirme Tablosu)

Yönerge Reçete #6 gereği içerik–alerjen ilişkisi yemeklerden **bağımsız** ayrı bir eşleştirme tablosunda tutulur:

```ts
export interface IngredientAllergenMapping {
  ingredientId: string;   // FK -> ingredients.json
  allergenId: AllergenGroup['id']; // FK -> allergenGroups.json
  basisNoteTr: string;    // Örn. "Buğday türevi olduğu için gluten içerir"
}
```

### 7.4. Tablo 4: `src/data/dishes.json` (Yemekler, Reçeteler ve ≥2 Doğrulanabilir Kaynak)

Yönerge Reçete #3 gereği her yemek için **en az 2 farklı güvenilir kaynak** (URL + erişim tarihi) ve **kaynaklar arası alerjen farkı** (`isOptionalOrSourceVariant` + `sourceDiscrepancies`) kayıtlıdır:

```ts
export interface DishIngredientEntry {
  ingredientId: string;   // FK -> ingredients.json
  /**
   * false: İncelenen tüm temel tariflerde standart malzeme
   * true : Bazı kaynaklarda yer alan, bazılarında olmayan değişken malzeme (örn. mercimek çorbasında un veya tereyağı)
   */
  isOptionalOrSourceVariant: boolean;
  /** Değişkense hangi kaynakta geçtiğini açıklayan not */
  variantNoteTr?: string;
  /** Değişken malzemenin geçtiği kaynakların `sources` içindeki 0 tabanlı indeksleri (değişkense zorunlu) */
  foundInSourceIndices?: number[];
}

export interface RecipeSource {
  sourceName: string;     // Örn. "T.C. Sağlık Bakanlığı / Ulusal Gıda Kompozisyon Portalı (TürKomp)" veya güvenilir mutfak kaynağı
  url: string;
  accessedAt: string;     // ISO tarih: "2026-10-15" (Rapor Kaynakça uyumlu)
  /** Bu kaynakta diğer kaynaklardan farklı olarak bulunan alerjenli malzemeler */
  notableDifferencesTr?: string;
}

export interface DishRecord {
  id: string;             // Örn. "mercimek_corbasi"
  nameTr: string;         // Örn. "Mercimek Çorbası"
  categoryId: UpperCategoryId;
  shortDescriptionTr: string;
  /** Görsel olarak karıştırılabilecek benzer yemek ID'leri (UI bilgilendirmesi için) */
  visuallySimilarDishIds: string[];
  ingredients: DishIngredientEntry[];
  /** En az 2 farklı kaynak zorunludur (test ile doğrulanır!) */
  sources: RecipeSource[];
  /** Kaynaklar arası alerjen farkının özet uyarısı (varsa) */
  sourceDiscrepancySummaryTr?: string;
}
```

### 7.5. Çözümlenmiş Alerjen Çıktısı (`ResolvedDishAllergenReport`)

`AllergenResolverService`, `DishRecord` + `ingredients.json` + `ingredientAllergens.json` + `allergenGroups.json` tablolarını birleştirerek **dinamik olarak** aşağıdaki çıktıyı üretir (asla elle yazılmış alerjen stringi kullanılmaz!):

```ts
export interface ResolvedAllergenWarning {
  allergen: AllergenGroup;
  /** 'standard': tüm kaynaklarda ortak malzemeden | 'source_variant': kaynaklar arası farktan türedi */
  certaintyType: 'standard' | 'source_variant';
  /** Bu alerjeni tetikleyen malzemelerin Türkçe adları (örn. ["Tereyağı", "Süt"]) */
  triggerIngredientsTr: string[];
  /** Hangi aday yemek(ler)den geldiği (AMBIGUOUS durumunda kritik!) */
  fromDishNamesTr: string[];
  /** Kaynak farkı varsa açıklayıcı uyarı */
  discrepancyNoteTr?: string;
  /** Birleştirilmiş uyarılarda her yemeğin kendi kesinlik katkısı */
  contributions: AllergenContribution[];
}

export interface AllergenContribution {
  dishId: string;
  dishNameTr: string;
  certaintyType: 'standard' | 'source_variant';
  triggerIngredientsTr: string[];
  discrepancyNoteTr?: string;
}
```

**Kesinlik Kuralı (alerjen düzeyinde):** Bir alerjen, yemeğin incelenen **her** kaynağında en az bir malzemeden tetikleniyorsa `standard`'dır (farklı kaynaklarda farklı malzemeden gelse bile — ör. ezogelinde bir tarifte bulgur, diğerinde un → Gluten `standard`). Yalnızca bazı kaynaklarda tetikleniyorsa `source_variant`'tır. Standart (değişken olmayan) malzemeler tüm kaynaklarda kabul edilir. Bir kaynakta malzeme seçenekli olarak anılıyorsa (ör. "su ya da et suyu", "tavuk suyu da kullanabilirsiniz") o kaynakta **var** sayılır — temkinli yorum: kesinlik yalnızca `standard` yönüne kayabilir, asla uyarı düşürmez. Varsayıma dayalı eşlemeler (ör. türü belirtilmemiş nişasta → gluten) `ingredientAllergens.basisNoteTr` ve yemeğin `sourceDiscrepancySummaryTr` alanında açıklanır; UI bu özeti CONFIDENT panelinde her zaman gösterir. Birleştirmede (`AMBIGUOUS`, tepsi özeti) üst düzey `certaintyType` temkinli olarak en ağır kademeyi alır; aday bazlı ayrım `contributions` içinde korunur.

---

## 8. Adapter Arayüzü ve Model Değiştirme Prosedürü

```ts
export interface InferenceRequest {
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  signal?: AbortSignal;
}

export interface InferenceEngine {
  readonly id: 'mock' | 'rest_api' | 'on_device';
  readonly displayNameTr: string;
  analyzeTray(request: InferenceRequest): Promise<RawTrayInferenceResponse>;
  checkHealth(): Promise<{ ok: boolean; detailTr: string; modelInfo?: string }>;
  /** Opsiyonel: GET /v1/model-info (REST API motoru) */
  getModelInfo?(): Promise<ModelInfoResponse>;
}
```

### Model Hazır Olduğunda Bağlama Adımları (Sıfır UI Değişikliği)
1. ML ekibi eğitilmiş modeli (örn. YOLO + sınıflandırıcı) `POST /v1/analyze-tray` sözleşmesine uyan bir FastAPI servisiyle ayağa kaldırır.
2. Kesin alt sınıflar `src/data/dishes.json`, `ingredients.json` ve `ingredientAllergens.json` dosyalarına işlenir (`npm test` ile şema + ≥2 kaynak + bütünlük testi geçirilir).
3. Uygulama içi **Ayarlar → Model Bağlantısı** ekranından (veya `.env` içindeki `EXPO_PUBLIC_INFERENCE_MODE=rest_api` ve `EXPO_PUBLIC_API_BASE_URL=http://<ip>:8000` ile) motor `REST API` moduna alınır.
4. "Bağlantıyı Test Et" ile `/v1/health` doğrulanır ve canlı yemekhane tepsi fotoğrafı ile demo yapılır.
