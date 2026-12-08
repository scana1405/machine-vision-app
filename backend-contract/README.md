# Tepsi Backend API Sözleşmesi (v2.0.0 — Sunucu Tabanlı Mimari)

Mobil uygulama **ince istemci (thin-client)** olarak çalışır:
- Mobil tarafta yerel veritabanı (`JSON`), karar eşiği veya alerjen çözümleme kodu **yoktur**.
- Model çıkarımı, karar politikası (`CONFIDENT` / `AMBIGUOUS` / `UNKNOWN_WITH_CATEGORY` / `UNKNOWN`), reçete eşleştirme ve TGK alerjen çözümlemesinin **tamamı sunucuda** yapılır.
- Mobil uygulama yalnızca sunucudan dönen JSON yanıtını doğrular ve ekranda gösterir.
- Sunucu adresi mobil uygulamada **Ayarlar → Backend Sunucu Adresi** ekranından istenildiği zaman değiştirilebilir (yeni APK derlemeye gerek kalmaz).

## Kritik Kurallar (PDF Yönergesi)
1. **LLM / Vision LLM yasağı (Etik #5):** Yemek tanıma, segmentasyon veya alerjen çıkarımı için LLM kullanılamaz.
2. **Alerjen kaynağı (Özellik #8):** Alerjen bilgisi görüntüden doğrudan tahmin edilmez; sunucudaki ilişkisel reçete–malzeme–TGK alerjen veritabanından türetilir.
3. **Tanınamadı kuralı (Özellik #9, R8):** `UNKNOWN` ve `UNKNOWN_WITH_CATEGORY` durumlarında `resolution.allergens` **kesinlikle `[]` (boş)** ve `requiresStaffConsultation: true` olmalıdır. Mobil uygulama bu kuralı ayrıca Zod ile zorunlu tutar.

## Uç Noktalar (Endpoints)

### 1. `GET /v1/health`
Ayarlar ekranındaki **"Bağlantıyı Test Et"** düğmesi tarafından çağrılır.
```json
{
  "status": "ok",
  "modelLoaded": true,
  "modelName": "izu-tray-yolo11-hier",
  "modelVersion": "1.0.0",
  "schemaVersion": "2.0.0"
}
```

### 2. `GET /v1/model-info` *(Opsiyonel)*
```json
{
  "modelName": "izu-tray-yolo11-hier",
  "modelVersion": "1.0.0",
  "supportedCategories": ["corba", "ana_yemek", "yardimci_yemek", "tatli", "yan_urun"],
  "supportedDishIds": ["mercimek_corbasi", "ezogelin_corbasi", "..."],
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

### 3. `POST /v1/analyze-tray`
- **İstek:** `multipart/form-data` (`image`: JPEG dosya, `include_debug`: `"false"`)
- **Yanıt (`200 OK`):** Tam çözümlenmiş analiz sonucu (`schemaVersion: "2.0.0"`). Örnek tam JSON için `sample_response.json` dosyasına bakın.
  - `regions[]`: Her bölgede `regionId`, `bbox` (`[0, 1]` normalize), `detectionConfidence`, `state` (`CONFIDENT | AMBIGUOUS | UNKNOWN_WITH_CATEGORY | UNKNOWN`), `upperCategory`, `upperCategoryConfidence`, `candidates`, `reasonCode`, `reasonTr`, `resolution`.
  - `trayAllergenSummary[]`: Tepsi geneli birleşik olası alerjen listesi.

### 4. `GET /v1/dishes`
Uygulamadaki **Reçete ve TGK Rehberi** ekranını doldurur. Doğrudan yemek dizisi (`[...]`) veya aşağıdaki nesne formatında dönebilir:
```json
{
  "categories": [{ "id": "corba", "nameTr": "Çorba", "eyebrowTr": "ÇORBA" }],
  "dishes": [
    {
      "id": "mercimek_corbasi",
      "nameTr": "Mercimek Çorbası",
      "categoryId": "corba",
      "shortDescriptionTr": "...",
      "visuallySimilarDishIds": ["ezogelin_corbasi"],
      "ingredients": [
        { "ingredientId": "bugday_unu", "nameTr": "Buğday unu", "isOptionalOrSourceVariant": false, "hasAllergen": true }
      ],
      "sources": [
        { "sourceName": "Yemek.com", "url": "https://...", "accessedAt": "2026-12-05" }
      ],
      "allergens": []
    }
  ],
  "tgkGroups": [
    {
      "group": {
        "id": "gluten",
        "tgkCode": 1,
        "nameTr": "Gluten içeren tahıllar",
        "shortNameTr": "Gluten",
        "descriptionTr": "Buğday, çavdar, arpa, yulaf ve türevleri",
        "iconName": "Wheat"
      },
      "ingredientNamesTr": ["Buğday unu"],
      "basisNotesTr": ["Buğday ürünü olduğu için gluten içerir."],
      "dishCount": 1
    }
  ]
}
```

### Hata Formatı (`4xx / 5xx`)
```json
{
  "error": {
    "code": "IMAGE_TOO_BLURRY | INVALID_IMAGE | MODEL_NOT_READY | INTERNAL_ERROR",
    "message": "İnsan tarafından okunabilir Türkçe hata açıklaması"
  }
}
```
