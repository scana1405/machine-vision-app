# Tepsi — Yemek Tanıma ve Olası Alerjen Tespiti

İstanbul Sabahattin Zaim Üniversitesi (İZÜ) YAM Makine Görmesi Projesi için React Native + Expo + TypeScript (strict) mobil uygulaması. Kullanıcı yemekhane tepsisinin fotoğrafını çeker veya galeriden seçer; uygulama tepsideki yemek bölgelerini ayırır, yemekleri tanır ve **olası** alerjenleri reçete veritabanından türetir.

> **Gizlilik:** Proje sunumları (16–17.12.2026) tamamlanana kadar bu repo herkese açık bir yerde yayınlanmaz.

Makine görmesi modeli henüz eğitilmediği için uygulama **Modüler Adapter Mimarisi** ile çalışır: şimdi `Mock` (4 demo senaryosu), model hazır olunca `REST API`, isteğe bağlı `On-Device`. UI ve karar kodu hangi kaynağın aktif olduğunu bilmez.

## Mimari

```text
Kamera / Galeri -> ImagePreprocessor
   -> InferenceEngine (Mock | RestApi | OnDevice)
   -> RawTrayInferenceResponse (Zod ile doğrulanır; alerjen alanı İÇEREMEZ)
   -> DecisionPolicyEngine (CONFIDENT | AMBIGUOUS | UNKNOWN_WITH_CATEGORY | UNKNOWN)
   -> AllergenResolverService (src/data ilişkisel reçete + TGK 14 alerjen)
   -> TrayAnalysisResult -> UI (tepsi kanvası, kartlar, 4 durumlu detay paneli)
```

Ayrıntılar: `ARCHITECTURE_CONTRACT.md`, tasarım: `DESIGN.md`, görev planı: `PLAN.md`.

## Klasör yapısı

```text
app/                  Expo Router ekranları (index, camera, results, catalog, settings)
src/components/       Arayüz bileşenleri
src/screens/          Ekran bileşenleri
src/data/             Reçete–içerik–alerjen JSON tabloları (dishes, ingredients, ingredientAllergens, allergenGroups, categories)
src/services/         inference/ decision/ allergen/ pipeline/ storage/
src/store/            Zustand uygulama durumu
src/theme/            Renk, tipografi, token'lar
src/types/            Sözleşme tipleri
__tests__/            Jest testleri (allergenResolver, appStore, dataIntegrity, decisionPolicy, restApiAdapter, safetyCopyAudit, settingsStorage, trayPipeline)
backend-contract/     ML ekibi için FastAPI sözleşme iskeleti ve kılavuz
```

## Kurulum

```bash
npm install
npx expo start
```

Telefonda **Expo Go** ile terminaldeki QR kodu okutun (telefon ve bilgisayar aynı ağda olmalı). Proje **Expo SDK 58** kullanır; Expo Go'nun SDK 58'i desteklediğinden emin olun, aksi halde geliştirme derlemesi (development build) gerekebilir. Diğer scriptler: `npm run android`, `npm run ios`, `npm run web`.

## Mock demo senaryoları

Varsayılan mod `mock`'tur. Dört senaryo şemadan geçen normalize bbox'lar içerir:

| Senaryo | Gösterdiği | PDF maddesi |
|---|---|---|
| `standard_tray` | 4 yemek de yüksek güvenle tanınır (CONFIDENT); küçük kırıntı bölgesi gürültü olarak elenir | F2, F3, F4, F5–F7 |
| `ambiguous_tray` | Görsel benzer çiftlerde (mercimek/ezogelin, pirinç/şehriyeli pilav) AMBIGUOUS: iki aday ve birleşik alerjenler, hangi adaydan geldiği belirtilerek | F10 |
| `unknown_tray` | `UNKNOWN_WITH_CATEGORY` ("Çorba — Yemek tanınamadı") ve `UNKNOWN`; alerjen üretilmez, personele yönlendirilir | F9, R8 |
| `source_discrepancy_tray` | Kaynaklar arası tarif/alerjen farkı (`source_variant`) uyarıları | R3 |

## Gerçek model API'sine geçiş

1. ML ekibi `backend-contract/` kılavuzuna göre sunucuyu çalıştırır (`backend-contract/README.md`).
2. Uygulamada **Ayarlar → REST API** seçip adresi (`http://<ip>:8000`) girin ve "Bağlantıyı Test Et" ile `/v1/health` doğrulayın (düğme, girilen taslak adresi kaydedip REST sunucusunu seçili moddan bağımsız olarak test eder; Mock mod için "Bağlı" sonucu dönmez); **veya** `.env` dosyasına (örnek: `.env.example`) şunları yazın:

```bash
EXPO_PUBLIC_INFERENCE_MODE=rest_api
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.10:8000
```

Öncelik: kullanıcının Ayarlar'da açıkça kaydettiği değer `.env`'yi geçer; "Ortam varsayılanına dön" kaydı siler ve `.env` yeniden geçerli olur.

## Testler

```bash
npm test            # Jest: karar politikası, alerjen çözümleyici, veri bütünlüğü, REST adapter, depolama, uygulama durumu, boru hattı, güvenlik metni denetimi (safetyCopyAudit)
npm run typecheck   # tsc --noEmit
```

## Karar eşikleri (varsayılan `ThresholdConfig`)

| Eşik | Varsayılan | Anlamı |
|---|---|---|
| `detectionMin` | 0.45 | Altındaki bölge gürültü olarak elenir |
| `categoryMin` (τ_cat) | 0.65 | Üst kategori kabul eşiği |
| `dishConfidentMin` (τ_dish) | 0.72 | Tekil kesin yemek kararı |
| `ambiguityMinTop1` | 0.38 | Kararsızlık için top-1 alt sınırı |
| `ambiguityMinTop2` | 0.25 | Kararsızlık için ikinci aday alt sınırı |
| `ambiguityMaxMargin` (δ_ambig) | 0.15 | `p1 - p2` bunun altındaysa kararsız |

| Durum | Koşul (özet) | Alerjen |
|---|---|---|
| `CONFIDENT` | kategori ≥ τ_cat, `d1 ≠ diger`, p1 ≥ τ_dish, p1 − p2 ≥ δ_ambig | Reçeteden türetilir |
| `AMBIGUOUS` | iki bilinen aday arasında kararsızlık | İki adayın birleşimi, kaynak aday belirtilerek |
| `UNKNOWN_WITH_CATEGORY` | `diger` baskın veya alt sınıf güveni düşük; kategori biliniyor | Üretilmez; personele yönlendirilir |
| `UNKNOWN` | üst kategori < τ_cat | Üretilmez; personele yönlendirilir |

Ek: veritabanında olmayan veya kategoriyle çelişen aday `UNKNOWN_WITH_CATEGORY`'ye düşer. Kesin kural metni: `ARCHITECTURE_CONTRACT.md` §6.

## Reçete veritabanı ve kaynak politikası

- İlişkisel tablolar `src/data/` altında: Türk Gıda Kodeksi 14 alerjen grubu, malzemeler, malzeme–alerjen eşleme tablosu (yemeklerden bağımsız) ve yemek reçeteleri.
- Her yemek için **en az 2 farklı kaynak** (URL + erişim tarihi) zorunludur; kaynaklar arasında değişen malzemeler `foundInSourceIndices` ile işaretlenir.
- **Alerjen düzeyinde kesinlik:** bir alerjen, yemeğin incelenen her kaynağında tetikleniyorsa `standard`, yalnızca bazılarında tetikleniyorsa `source_variant` olur. Temkinli yorum uyarıyı asla düşürmez.
- Temkinli eşlemeler: bulyon/et suyu → kereviz; türü belirtilmemiş nişasta → gluten; sirke → sülfit; margarin → soya/süt (her biri `basisNoteTr` ile açıklanır).
- TürKomp'a (Ulusal Gıda Kompozisyon Portalı) erişilemediği için MEB MEGEP modülleri kurumsal kaynak olarak kullanılmıştır.

## PDF izlenebilirlik

Her yönerge maddesinin hangi dosya ve testle karşılandığı `PLAN.md` §4 (İzlenebilirlik Matrisi) içindedir.

## Etik kurallar

- **LLM yok:** Yemek tanıma, segmentasyon veya alerjen tespiti için hiçbir LLM / Vision LLM API'si kullanılmaz (Etik Kural #5).
- **Kesin güvence yok:** Sonuçlar yalnızca olası alerjenleri gösterir; "alerjen içermez" ifadesi veya "güvenli" rozeti yoktur. Alerjenler görüntüden değil, reçete veritabanından türetilir. Kesin bilgi için yemekhane personeline danışılmalıdır.
