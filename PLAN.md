# PLAN.md — Çoklu AI Agent Geliştirme ve Orkestrasyon Planı

> **Proje:** Tepsi — YAM Makine Görmesi Projesi Mobil Uygulaması (İZÜ, 2026)
> **Teknoloji Yığını:** React Native (Expo SDK 52+, TypeScript strict, Expo Router veya React Navigation, Zod, `react-native-svg`, `expo-camera`, `expo-image-picker`, `expo-image-manipulator`, `lucide-react-native`, Jest)
> **Orkestrasyon Modeli:** **Claude Opus 5.5** (Ana Orkestratör + Uyum Denetçisi) & **Claude Sonnet 5.5** (Uzman Geliştirici ve Test Subagent'ları)

---

## 1. Çoklu Agent Rol ve Dosya Sahipliği Haritası

Paralel çalışan subagent'ların birbirinin dosyalarını ezmemesi için **katı dosya sahipliği (file ownership)** uygulanır:

| Agent Adı | Model | Rol | Sahip Olduğu Dizin / Dosyalar |
|---|---|---|---|
| **Ana Oturum (Orchestrator)** | **Opus 5.5** | Faz planlama, görev dağıtımı, entegrasyon, kapı (gate) onayı | Yalnızca koordinasyon; ağır kod yazımını Sonnet subagent'larına delege eder |
| `scaffold-builder` | **Sonnet 5.5** | Expo kurulumu, tema tokenları, navigasyon iskeleti, ilişkisel veri dosyaları | `package.json`, `app.json`, `tsconfig.json`, `src/theme/*`, `src/types/*`, `src/data/*`, `app/_layout.tsx` |
| `inference-engineer` | **Sonnet 5.5** | Sözleşme (Zod), Inference Adapter'ları (Mock/REST/OnDevice), Karar Motoru, Alerjen Çözümleyici, Store | `src/services/inference/*`, `src/services/decision/*`, `src/services/allergen/*`, `src/services/storage/*`, `src/store/*` |
| `ui-artisan` | **Sonnet 5.5** | `DESIGN.md`'ye %100 uyumlu bileşenler ve tüm ekranlar | `src/components/*`, `src/screens/*`, `app/(tabs)/*` veya `app/*.tsx` |
| `test-verifier` | **Sonnet 5.5** | Birim testler, şema/veri bütünlük testleri, `tsc`, lint ve regresyon doğrulaması | `__tests__/*`, `jest.config.*` (kod hatası bulursa düzeltme raporunu Orchestrator'a verir) |
| `compliance-auditor` | **Opus 5.5** | Salt-okunur (read-only) üst seviye kod, PDF gereksinim ve Anti-AI-Slop denetçisi | Yazma yetkisi yoktur; her faz sonunda **PASS / FAIL + Somut Düzeltme Listesi** üretir |

---

## 2. Hedef Proje Dizin Yapısı

```text
makine-gormesi-mobil/
├── CLAUDE.md
├── PLAN.md
├── DESIGN.md
├── ARCHITECTURE_CONTRACT.md
├── .claude/
│   └── agents/
│       ├── scaffold-builder.md
│       ├── inference-engineer.md
│       ├── ui-artisan.md
│       ├── test-verifier.md
│       └── compliance-auditor.md
├── app/                              # Expo Router ekran girişleri
│   ├── _layout.tsx                   # Font yükleme, SafeArea, Provider
│   ├── index.tsx                     # Ana Ekran (HomeScreen)
│   ├── camera.tsx                    # Kamera Çekim Ekranı (CameraScreen)
│   ├── results.tsx                   # Analiz & Sonuçlar Ekranı (ResultsScreen)
│   ├── catalog.tsx                   # Reçete & TGK 14 Alerjen Rehberi
│   └── settings.tsx                  # Model Bağlantısı & Eşik Ayarları
├── assets/
│   └── demo-trays/                   # Mock demo senaryoları için temiz örnek tepsi görselleri / SVG fallback
├── src/
│   ├── theme/
│   │   ├── brand.ts                  # Uygulama adı, İZÜ meta bilgileri, sabit yasal uyarı metinleri
│   │   ├── colors.ts                 # DESIGN.md §2 renk tokenları
│   │   ├── typography.ts             # Lora + Plus Jakarta Sans + JetBrains Mono stilleri
│   │   └── tokens.ts                 # Spacing, radii, touch targets
│   ├── types/
│   │   ├── taxonomy.ts               # UpperCategoryId, CategoryMeta
│   │   ├── inference.ts              # NormalizedBoundingBox, RawTrayInferenceResponse, InferenceEngine
│   │   ├── decision.ts               # DecisionState, ThresholdConfig, EvaluatedRegion
│   │   └── database.ts               # AllergenGroup, Ingredient, DishRecord, ResolvedAllergenWarning
│   ├── data/                         # İlişkisel Reçete & Alerjen Veritabanı (Arşiv & Rapor uyumlu)
│   │   ├── categories.json           # 5 üst kategori tanımı
│   │   ├── allergenGroups.json       # Türk Gıda Kodeksi 14 alerjen grubu (Ek-1)
│   │   ├── ingredients.json          # Malzeme kataloğu
│   │   ├── ingredientAllergens.json  # Ayrı İçerik–Alerjen eşleştirme tablosu (Reçete Kuralı #6)
│   │   ├── dishes.json               # 12 seed yemek (4 üst kategori × 3 alt sınıf), her biri ≥2 kaynaklı
│   │   └── index.ts                  # Tipli veri yükleyici & lookup map'ler
│   ├── services/
│   │   ├── inference/
│   │   │   ├── schemas.ts            # RawTrayInferenceResponse Zod doğrulama şemaları
│   │   │   ├── imagePreprocessor.ts  # Resize (max 1280px), EXIF düzeltme, JPEG export, bölge kırpma (crop)
│   │   │   ├── mockScenarios.ts      # 4 zorunlu akademik demo senaryosu
│   │   │   ├── MockInferenceAdapter.ts
│   │   │   ├── RestApiInferenceAdapter.ts  # FastAPI /v1/analyze-tray, /v1/health, /v1/model-info
│   │   │   ├── OnDeviceInferenceAdapter.ts # Genişletilebilir TFLite/ONNX yuvası (net hata mesajlı stub)
│   │   │   └── InferenceEngineFactory.ts
│   │   ├── decision/
│   │   │   └── DecisionPolicyEngine.ts     # Saf fonksiyon: τ_cat, τ_dish, δ_ambig karar mantığı
│   │   ├── allergen/
│   │   │   └── AllergenResolverService.ts  # Reçete→Malzeme→Alerjen join + AMBIGUOUS union + UNKNOWN boş garanti
│   │   ├── pipeline/
│   │   │   └── TrayAnalysisPipeline.ts     # Uçtan uca orkestrasyon (Preprocess → Infer → Decide → Resolve → Crop)
│   │   └── storage/
│   │       └── settingsStorage.ts          # AsyncStorage ile motor seçimi, API URL, eşik kalıcılığı ve son taramalar
│   ├── store/
│   │   └── useAppStore.ts                  # Zustand veya React Context durum yönetimi
│   ├── components/
│   │   ├── common/                   # EditorialButton, SectionHeader, DisclaimerFooter, EmptyState
│   │   ├── tray/
│   │   │   ├── AnnotatedTrayCanvas.tsx     # Etkileşimli SVG bounding box (solid/dashed/dotted)
│   │   │   ├── DishThumbnailStrip.tsx      # Kırpılmış bölge kartları yatay şeridi
│   │   │   └── TrayAllergenSummaryBar.tsx  # Tepsi geneli birleşik olası alerjen özeti
│   │   ├── detail/
│   │   │   ├── ConfidentDishPanel.tsx      # Durum A: İçindekiler, Standart/Değişken Alerjen, ≥2 Kaynak akordeonu
│   │   │   ├── AmbiguousDishPanel.tsx      # Durum B: Yan yana 2 aday + Birleşik Alerjen Uyarısı
│   │   │   ├── UnknownDishPanel.tsx        # Durum C & D: Üst kategori (varsa) + Alerjensiz + Personel yönlendirmesi
│   │   │   ├── AllergenBadge.tsx           # 3 kademeli erişilebilir alerjen kartı
│   │   │   └── RecipeSourcesAccordion.tsx  # ≥2 kaynak, URL, erişim tarihi ve fark notu
│   │   └── home/
│   │       └── TrayIllustrationSvg.tsx     # Sade geometrik yemekhane tepsisi SVG (slop-free)
│   └── screens/
│       ├── HomeScreen.tsx
│       ├── CameraScreen.tsx
│       ├── ResultsScreen.tsx
│       ├── CatalogScreen.tsx
│       └── SettingsScreen.tsx
└── __tests__/
    ├── dataIntegrity.test.ts         # FK bütünlüğü, ≥2 kaynak, 14 TGK grubu, ≥9 alt sınıf doğrulaması
    ├── decisionPolicy.test.ts        # Tüm eşik sınırları, CONFIDENT/AMBIGUOUS/UNKNOWN_WITH_CATEGORY/UNKNOWN
    ├── allergenResolver.test.ts      # Standart vs kaynak farkı, AMBIGUOUS union, UNKNOWN→boş garanti
    ├── restApiAdapter.test.ts        # Mock fetch ile multipart upload, timeout, Zod validation, hata yönetimi
    └── safetyCopyAudit.test.ts       # Kaynak kodda yasak ifadelerin ("alerjen içermez", LLM API çağrısı vb.) bulunmadığını doğrular
```

---

## 3. Fazlar ve Paralel Çalışma Akışı (Execution DAG)

```text
[Faz 0: Kurulum & Sözleşme Tipleri] (scaffold-builder)
                  │
     ┌────────────┴────────────┐  ← PARALEL ÇALIŞABİLİR (Sıfır dosya çakışması!)
     ▼                         ▼
[Faz 1A: İlişkisel DB]   [Faz 1B: Çekirdek Motor]
 (scaffold-builder)       (inference-engineer)
     │                         │
     └────────────┬────────────┘
                  ▼
     [Faz 2: Pipeline + Store + Birim Testler]
      (inference-engineer → test-verifier)
                  │
                  ▼  [OPUS GATE #1: compliance-auditor]
                  │
     ┌────────────┴────────────┐  ← PARALEL ÇALIŞABİLİR
     ▼                         ▼
[Faz 3A: Temel UI &      [Faz 3B: İmza Sonuç
 Home/Camera/Settings]    Kanvası & 4-Durumlu Detay]
 (ui-artisan #1)          (ui-artisan #2)
     │                         │
     └────────────┬────────────┘
                  ▼
     [Faz 4: Ekran Entegrasyonu & Reçete Rehberi]
      (ui-artisan)
                  │
                  ▼
     [Faz 5: Kapsamlı Test, Anti-Slop & Güvenlik Denetimi]
      (test-verifier + compliance-auditor)
                  │
                  ▼
     [Faz 6: Model Bağlama Kılavuzu & FastAPI Örnek İskelet (Opsiyonel)]
      (inference-engineer → Opus Final Onay)
```

---

### Faz 0: Proje İskeleti, Fontlar ve Tip Sözleşmesi
- **Atanan Subagent:** `scaffold-builder` (Sonnet 5.5)
- **Okuması Gerekenler:** `ARCHITECTURE_CONTRACT.md`, `DESIGN.md`
- **Görevler:**
  1. Expo TypeScript (`blank-typescript` / Expo Router) projesini `makine-gormesi-mobil/` içinde başlat (`tsconfig.json` `strict: true`).
  2. Gerekli bağımlılıkları kur: `expo-router`, `expo-camera`, `expo-image-picker`, `expo-image-manipulator`, `expo-haptics`, `expo-font`, `@expo-google-fonts/lora`, `@expo-google-fonts/plus-jakarta-sans`, `@expo-google-fonts/jetbrains-mono`, `react-native-svg`, `react-native-safe-area-context`, `lucide-react-native`, `zod`, `zustand`, `@react-native-async-storage/async-storage`, `jest`, `ts-jest`, `@types/jest`.
  3. `src/theme/{brand,colors,typography,tokens}.ts` dosyalarını `DESIGN.md` tokenlarına birebir uygun oluştur.
  4. `src/types/{taxonomy,inference,decision,database}.ts` tiplerini `ARCHITECTURE_CONTRACT.md`'ye birebir uygun oluştur.
  5. `app/_layout.tsx` içinde 3 font ailesini yükle ve sıcak taş canvas arka planı (`#F6F2EA`) ayarla.
- **Orchestrator (Opus 5.5) Kapı Kontrolü:**
  - `npx tsc --noEmit` sıfır hata.
  - Tüm tipler `ARCHITECTURE_CONTRACT.md` ile %100 örtüşüyor.

---

### Faz 1: İlişkisel Reçete–Alerjen Veritabanı & Çıkarım/Karar Çekirdeği *(PARALEL)*

> **Opus Orchestrator Notu:** Faz 1A (`src/data/*`) ve Faz 1B (`src/services/inference/*`, `src/services/decision/*`) tamamen farklı dosyalara dokunur. **Aynı turda paralel 2 subagent çağrısı** ile çalıştır.

#### Faz 1A — İlişkisel Reçete & TGK Alerjen Veritabanı
- **Atanan Subagent:** `scaffold-builder` (Sonnet 5.5)
- **Görevler:**
  1. `src/data/categories.json`: 5 üst kategori (`corba`, `ana_yemek`, `yardimci_yemek`, `tatli`, `yan_urun`).
  2. `src/data/allergenGroups.json`: Türk Gıda Kodeksi Ek-1'deki **14 alerjen grubunun tamamı** (numaralı, Türkçe açıklamalı, Lucide ikon adlarıyla).
  3. `src/data/ingredients.json`: 12 yemek için gereken tüm temel ve değişken malzemeler.
  4. `src/data/ingredientAllergens.json`: Malzeme → TGK Alerjen eşleştirme tablosu (ayrı ilişkisel tablo!).
  5. `src/data/dishes.json`: 4 üst kategori × 3 alt sınıf = **12 gerçekçi İZÜ yemekhane yemeği** (3 görsel olarak benzer çift dahil: `mercimek_corbasi`/`ezogelin_corbasi`, `etli_nohut`/`kuru_fasulye`, `pirinc_pilavi`/`sehriyeli_pilav`).
     - **Zorunlu:** Her yemek için **en az 2 gerçek, doğrulanabilir kaynak** (ör. TürKomp / Ulusal Gıda Kompozisyon Portalı, Türk Mutfağı referans kaynakları) + `url` + `accessedAt`.
     - **Zorunlu:** En az 3 yemekte (ör. `mercimek_corbasi` → bazı tariflerde buğday unu/tereyağı, `etli_nohut` → tereyağı/sıvı yağ farkı, `ezogelin_corbasi` → un/tereyağı farkı) `isOptionalOrSourceVariant: true` ve `sourceDiscrepancySummaryTr` tanımlanır.
  6. `src/data/index.ts`: Tipli erişim yardımcıları (`getDishById`, `getAllergenById`, `getIngredientById`, `getAllergensForIngredient`).

#### Faz 1B — Adapter Katmanı & Karar Politikası Motoru
- **Atanan Subagent:** `inference-engineer` (Sonnet 5.5)
- **Görevler:**
  1. `src/services/inference/schemas.ts`: `RawTrayInferenceResponse` için sıkı Zod şemaları (`[0, 1]` bbox sınırı, `schemaVersion: '1.0.0'`, skor aralığı kontrolü).
  2. `src/services/decision/DecisionPolicyEngine.ts`: `ARCHITECTURE_CONTRACT.md` §6'daki tüm karar kurallarını saf, yan-etkisiz fonksiyonlar olarak uygula (`evaluateRegion`, `evaluateTray`, `DEFAULT_THRESHOLDS`).
  3. `src/services/inference/mockScenarios.ts` ve `MockInferenceAdapter.ts`:
     - Gerçekçi gecikme simülasyonu (650ms, iptal edilebilir `AbortSignal` destekli) + 4 seçilebilir akademik demo senaryosu:
       1. `standard_tray`: 4 kesin yemek (`mercimek_corbasi` %96, `etli_nohut` %94, `bulgur_pilavi` %97, `sutlac` %98) — PDF sayfa 1 örneğinin birebir ruhu!
       2. `ambiguous_tray`: `pirinc_pilavi` (%48) vs `sehriyeli_pilav` (%44) [Gluten farkı!] + `mercimek_corbasi` (%51) vs `ezogelin_corbasi` (%43) + `etli_nohut` (%91).
       3. `unknown_tray`: `corba` (%89) + `diger` (%78) → `"Çorba — Yemek tanınamadı"` + tamamen belirsiz bir bölge (`UNKNOWN`) + 1 kesin yemek (`sutlac` %95).
       4. `source_discrepancy_tray`: Kaynaklar arası alerjen farkı taşıyan yemekler (`mercimek_corbasi` un/tereyağı farkı + `tavuk_sote` süt/tereyağı farkı + `pirinc_pilavi`).
  4. `src/services/inference/RestApiInferenceAdapter.ts`:
     - `POST /v1/analyze-tray` (`FormData` multipart yükleme, 15s timeout, `AbortSignal`, Zod doğrulaması, Türkçe anlamlı ağ/sunucu hata mesajları).
     - `GET /v1/health` ve `GET /v1/model-info` çağrıları.
  5. `src/services/inference/OnDeviceInferenceAdapter.ts`: Arayüzü uygulayan temiz genişletme yuvası (`checkHealth` → model paketi bekleniyor durumu).
  6. `src/services/inference/imagePreprocessor.ts`: `expo-image-manipulator` ile görüntüyü max 1280px'e ölçekleme + tespit edilen her bbox için gerçek bölge kırpma (`cropRegionThumbnail`).

---

### Faz 2: Alerjen Çözümleyici, Pipeline, State Yönetimi ve Çekirdek Birim Testleri
- **Atanan Subagent'lar:** Önce `inference-engineer` (Sonnet 5.5), ardından `test-verifier` (Sonnet 5.5)
- **Görevler (`inference-engineer`):**
  1. `src/services/allergen/AllergenResolverService.ts`:
     - `CONFIDENT` → standart alerjenler + kaynak farklılığı (`source_variant`) alerjenleri + tetikleyen malzeme adları.
     - `AMBIGUOUS` → her aday için ayrı rapor + **birleşik (union) alerjen listesi** (`fromDishNamesTr` ile kaynak yemek etiketli).
     - `UNKNOWN` / `UNKNOWN_WITH_CATEGORY` → **KESİNLİKLE boş alerjen dizisi** ve `requiresStaffConsultation: true`.
     - Tepsi geneli birleşik alerjen özeti hesaplayıcısı (`buildTrayAllergenSummary`).
  2. `src/services/pipeline/TrayAnalysisPipeline.ts`: `Preprocess → InferenceEngine → DecisionPolicyEngine → AllergenResolverService → CropThumbnails` aşamalarını adım callback'i (`onProgress`) ile orkestre eder.
  3. `src/services/storage/settingsStorage.ts` ve `src/store/useAppStore.ts`: Motor modu (`mock | rest_api | on_device`), aktif Mock senaryosu, REST API URL, `ThresholdConfig`, son analiz sonucu ve son 5 tarama geçmişi.
- **Görevler (`test-verifier`):**
  1. `__tests__/dataIntegrity.test.ts`: 14 TGK grubu, ≥9 alt sınıf, her yemekte ≥2 kaynak + URL + tarih, tüm FK referanslarının geçerliliği.
  2. `__tests__/decisionPolicy.test.ts`: Eşik sınır durumları (`0.72` vs `0.719`, marj `0.14` vs `0.15`, `diger` baskınlığı, düşük üst kategori).
  3. `__tests__/allergenResolver.test.ts`: `UNKNOWN` durumunda alerjen üretilmediği, `AMBIGUOUS` durumunda union + kaynak yemek ayrımı, `source_variant` tespiti.
  4. `__tests__/restApiAdapter.test.ts`: Başarılı parse, bozuk JSON'da Zod reddi, timeout/iptal ve ağ hatası yakalama.
- **OPUS GATE #1 (`compliance-auditor` — Opus 5.5):**
  - Tüm Jest testleri yeşil + `tsc --noEmit` temiz.
  - Veri ve karar katmanında hiçbir PDF kuralı ihlal edilmedi (LLM yok, alerjen modelden gelmiyor, UNKNOWN alerjen üretmiyor).

---

### Faz 3: Anti-Slop Tasarım Bileşenleri ve Ekranların İnşası *(PARALEL)*

> **Opus Orchestrator Notu:** UI geliştirmesini dosya çakışması olmayacak şekilde iki odaklı dalgaya (veya 2 paralel `ui-artisan` oturumuna) bölebilirsin:
> - **Dalga 3A:** Ortak bileşenler (`src/components/common/*`, `src/components/home/*`) + `HomeScreen`, `CameraScreen`, `SettingsScreen`.
> - **Dalga 3B:** İmza sonuç bileşenleri (`src/components/tray/*`, `src/components/detail/*`) + `ResultsScreen`.

- **Atanan Subagent:** `ui-artisan` (Sonnet 5.5)
- **Zorunlu Referans:** `DESIGN.md` (tüm renkler, fontlar, yasaklar ve Türkçe copywriting kuralları)
- **Dalga 3A Teslimatları:**
  - `EditorialButton`, `SectionHeader`, `DisclaimerFooter`, `TrayIllustrationSvg`.
  - `HomeScreen`: Zaim bordo-kil ana CTA (`Tepsiyi Fotoğrafla`), ikincil galeri CTA (`Galeriden Tepsi Seç`), 45° çekim ipucu, Mock modda 4 senaryo hızlı test şeridi, son taramalar.
  - `CameraScreen`: `expo-camera` canlı önizleme, 4:3 tepsi köşe kılavuzu, açı ipucu, deklanşör + haptics, galeri & flaş butonları, izin reddi için zarif yönlendirme ekranı.
  - `SettingsScreen`: Motor seçici (`Mock` / `REST API` / `On-Device`), API URL + `/v1/health` canlı test butonu, eşik denetçisi (`τ_cat`, `τ_dish`, `δ_ambig` + varsayılana sıfırla), akademik şeffaflık notu.
- **Dalga 3B Teslimatları:**
  - `AnnotatedTrayCanvas`: Fotoğraf üzerinde oransal `react-native-svg` kutuları (`CONFIDENT` düz, `AMBIGUOUS` kesikli, `UNKNOWN` noktalı), dokunarak seçim, odaklanma/soluklaştırma, kutuları gizle/göster anahtarı.
  - `TrayAllergenSummaryBar`: Tepsi geneli birleşik olası alerjen özeti + `"Reçete veritabanından türetildi"` açıklama modalı.
  - `DishThumbnailStrip`: Her tespit edilen bölgenin kırpılmış görseli, kategori kaşı, yemek adı/durumu ve güven metriği.
  - `ConfidentDishPanel`, `AmbiguousDishPanel` (2 aday yan yana + birleşik alerjen uyarısı), `UnknownDishPanel` (alerjensiz + personel yönlendirme), `AllergenBadge`, `RecipeSourcesAccordion`.
  - `ResultsScreen`: Analiz aşaması (`AnalyzingOverlay`) + etkileşimli sonuç görünümü + kalıcı bilgilendirme alt notu.

---

### Faz 4: Reçete & TGK Rehberi ve Tam Ekran Entegrasyonu
- **Atanan Subagent:** `ui-artisan` (Sonnet 5.5)
- **Görevler:**
  1. `CatalogScreen` (`app/catalog.tsx`):
     - Sekme 1: Kategori filtreli yemek & reçete kataloğu (içindekiler, türetilen alerjenler, benzer yemek çiftleri, ≥2 kaynak + tarih).
     - Sekme 2: Türk Gıda Kodeksi 14 Alerjen Grubu referans kartları.
  2. Tüm Expo Router sayfalarının (`app/*.tsx`) temiz navigasyon geçişleriyle bağlanması (geri tuşu, yeni tarama başlatma, geçmişten sonuç açma).
  3. Demo senaryoları için `assets/demo-trays/` altında temiz, görsel olarak tutarlı örnek yemekhane tepsi görselleri (veya SVG/PNG mock tepsi placeholder'ı + kullanıcının kendi galerisinden seçtiği gerçek fotoğrafla da tüm senaryoları çalıştırabilme desteği).

---

### Faz 5: Kapsamlı Doğrulama, Güvenlik Metni & Anti-Slop Denetimi
- **Atanan Subagent'lar:** `test-verifier` (Sonnet 5.5) → `compliance-auditor` (Opus 5.5)
- **Görevler (`test-verifier`):**
  1. `__tests__/safetyCopyAudit.test.ts` yaz ve çalıştır:
     - Tüm `src/` ve `app/` dosyalarında yasak ifadeleri tarar (`alerjen içermez`, `alerjensiz`, `güvenle yiyebilirsiniz`, `görüntüde .* tespit edildi`, `openai.com`, `anthropic.com`, `generativelanguage.googleapis.com`).
     - UI bileşenlerinde yasak AI slop kalıplarını tarar (emoji karakterleri, `#6366F1` vb.).
  2. `npm test` (tüm test paketleri), `npx tsc --noEmit`, `npx expo-doctor` / lint çalıştır.
- **OPUS GATE #2 (`compliance-auditor` — Opus 5.5):**
  - PDF Gereksinim İzlenebilirlik Matrisi (§4) üzerinden tek tek kontrol.
  - `DESIGN.md` Anti-AI-Slop Kontrol Listesi üzerinden UI kod incelemesi.
  - Herhangi bir **FAIL** maddesi varsa Opus Orchestrator ilgili Sonnet subagent'ına hedefli düzeltme görevi açar ve tekrar doğrular.

---

### Faz 6: ML Ekibi Teslim Kılavuzu & Hazır FastAPI Sözleşme İskeleti
- **Atanan Subagent:** `inference-engineer` (Sonnet 5.5)
- **Görevler:**
  1. `backend-contract/README.md` ve `backend-contract/fastapi_stub.py`: ML ekibinin eğitilmiş YOLO/sınıflandırıcı modelini 10 dakikada bağlayabileceği, `ARCHITECTURE_CONTRACT.md` §5 ile %100 uyumlu minimal FastAPI referans sunucu şablonu (Pydantic modelleri + `/v1/health`, `/v1/model-info`, `/v1/analyze-tray` iskeleti).
  2. `README.md`: Projeyi kurma, Expo Go ile telefonda çalıştırma, Mock demo senaryolarını test etme ve gerçek model API'sine geçiş kılavuzu.

---

## 4. PDF Yönergesi İzlenebilirlik Matrisi (Grading Traceability)

| PDF Maddesi | Gereksinim Özeti | Karşılayan Kod / Dosya | Doğrulama Testi / Denetim |
|---|---|---|---|
| **F1** | Kamera çekimi veya galeriden yükleme | `CameraScreen.tsx`, `HomeScreen.tsx` (`expo-camera`, `expo-image-picker`) | Manuel + UI denetimi |
| **F2** | Tepsideki farklı yemek bölgelerini ayırma | `AnnotatedTrayCanvas.tsx`, `DishThumbnailStrip.tsx`, `imagePreprocessor.ts` | `restApiAdapter.test.ts` |
| **F3** | 5 üst kategori belirleme | `categories.json`, `DecisionPolicyEngine.ts` | `dataIntegrity.test.ts`, `decisionPolicy.test.ts` |
| **F4** | Kategori içi yemek sınıfı (≥3 üst × ≥3 alt = ≥9 + benzer çift) | `dishes.json` (4 üst × 3 alt = 12 yemek, 3 benzer çift) | `dataIntegrity.test.ts` |
| **F5–F6** | Reçete DB eşleştirme + içerikten alerjen belirleme | `ingredients.json`, `ingredientAllergens.json`, `AllergenResolverService.ts` | `allergenResolver.test.ts` |
| **F7** | Kategori, yemek adı, reçete içeriği ve olası alerjen gösterimi | `ResultsScreen.tsx`, `ConfidentDishPanel.tsx` | Opus UI denetimi |
| **F8** | Alerjen görüntüden doğrudan tespit edilmiş gibi sunulmamalı | `TrayAllergenSummaryBar.tsx`, `DisclaimerFooter.tsx`, `RawTrayInferenceResponse` | `safetyCopyAudit.test.ts` |
| **F9** | Tanınmayan yemekte zorunlu atama yok; üst kategori gösterilir (`"Çorba — Yemek tanınamadı"`) | `DecisionPolicyEngine.ts` (`UNKNOWN_WITH_CATEGORY`), `UnknownDishPanel.tsx` | `decisionPolicy.test.ts` |
| **F10** | Görsel benzerlikte kararsızlıkta olası yemekler + alerjenleri birlikte | `DecisionPolicyEngine.ts` (`AMBIGUOUS`), `AmbiguousDishPanel.tsx`, `AllergenResolverService.ts` | `decisionPolicy.test.ts`, `allergenResolver.test.ts` |
| **F11** | Belirsizlik güven eşiği şeffaf ve açıklanabilir | `ThresholdConfig`, `SettingsScreen.tsx` | `decisionPolicy.test.ts` |
| **R3** | Her yemek için ≥2 kaynak + alerjen farkı kaydı ve uyarısı | `dishes.json`, `RecipeSourcesAccordion.tsx`, `source_variant` rozetleri | `dataIntegrity.test.ts`, `allergenResolver.test.ts` |
| **R4–R5** | Kesin içerik iddiası yok; "alerjen içermez" sonucu ASLA verilmez | `DESIGN.md` §6, `AllergenBadge.tsx` (`none_listed`), `DisclaimerFooter.tsx` | `safetyCopyAudit.test.ts` |
| **R6–R7** | Ayrı içerik–alerjen tablosu + TGK 14 alerjen grubu | `ingredientAllergens.json`, `allergenGroups.json`, `CatalogScreen.tsx` | `dataIntegrity.test.ts` |
| **R8** | Tanınamadı sonucunda alerjen üretilmez, personele yönlendirilir | `AllergenResolverService.ts`, `UnknownDishPanel.tsx` | `allergenResolver.test.ts` |
| **Etik #5** | LLM / Vision LLM API kullanımı yasak | `CLAUDE.md`, `InferenceEngine` yalnızca CV/REST/On-Device | `safetyCopyAudit.test.ts` |
| **Etik #6** | Sunum bitene kadar açık yayın yok | `CLAUDE.md` (repo yerel/özel tutulur) | Süreç kuralı |
