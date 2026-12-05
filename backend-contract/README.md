# Tepsi Model Sunucusu — ML Ekibi Teslim Kılavuzu

Bu klasör, eğitilmiş modelinizi (YOLO + hiyerarşik sınıflandırıcı vb.) **10 dakikada** Tepsi mobil uygulamasına bağlamanız için `ARCHITECTURE_CONTRACT.md` §4–§5 ile birebir uyumlu bir FastAPI iskeleti içerir. Mobil tarafta UI veya karar kodu değişmez.

| Dosya | Amaç |
|---|---|
| `fastapi_stub.py` | Pydantic v2 modelleri, 3 endpoint, `TrayModel` arayüzü, `DemoTrayModel` |
| `requirements.txt` | Python bağımlılıkları (LLM kütüphanesi YOK) |
| `sample_response.json` | Mobil Zod şemasından geçen örnek yanıt |
| `test_contract.py` | Sözleşme testleri (pytest) |

## Kritik kurallar

1. **Alerjen alanı döndürmeyin.** Yanıtta `allergen`/`alerjen` içeren hiçbir anahtar olamaz. Alerjenler yalnızca mobil uygulamadaki reçete–içerik–alerjen veritabanından (`src/data/`) türetilir; model "görüntüden alerjen tespit etti" izlenimi verilemez (PDF Beklenen Özellik #8). Mobil şema böyle bir yanıtı `SCHEMA_MISMATCH` ile reddeder; iskelet de Pydantic `extra='forbid'` ile engeller.
2. **LLM / Vision LLM kullanmayın** (OpenAI, Anthropic, Gemini vb. yasak — Proje Etik Kural #5).
3. **Eşik uygulamayın, sınıf zorlamayın.** Karar eşikleri (`τ_cat`, `τ_dish`, `δ_ambig`) sunucuda uygulanmaz; deterministik karar mobildeki `DecisionPolicyEngine`'dedir. Sunucu yalnızca ham (softmax) olasılıkları döndürür. Düşük güvenli bölgeleri de gönderin; `UNKNOWN`/`AMBIGUOUS` kararını mobil verir.

## 10 dakikada bağlama

```bash
cd backend-contract
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 1) Model olmadan uçtan uca deneme (mobil MOCK standard_tray ile aynı bölgeler):
TEPSI_DEMO_MODEL=1 uvicorn fastapi_stub:app --host 0.0.0.0 --port 8000
#    (alternatif: python fastapi_stub.py --demo)

# 2) Kendi modeliniz: fastapi_stub.py içinde TrayModel'i uygulayın
#    (load + predict; TODO bloğuna bakın) ve _create_default_model() içinde döndürün.
```

`TrayModel.predict(image: PIL.Image) -> list[RawDetectedRegion]`: görsel zaten `ImageOps.exif_transpose` ile döndürülmüş RGB gelir. Ultralytics tespitinden (`boxes.xyxyn` veya piksel xyxy → `x=x1/W, y=y1/H, width=(x2-x1)/W, height=(y2-y1)/H`) bölgeleri alın, her kırpımı sınıflandırıp softmax ile top-k üretin.

## Sözleşme özeti

`RawTrayInferenceResponse` (`schemaVersion` her zaman `"1.0.0"`):

| Alan | Tip / Kural |
|---|---|
| `modelName`, `modelVersion` | boş olmayan string |
| `inferenceTimeMs` | sayı ≥ 0 |
| `imageDimensions` | `{width, height}` tam sayı > 0 (EXIF düzeltilmiş görsel) |
| `regions[]` | `regionId` yanıt içinde benzersiz |
| `regions[].bbox` | **normalize** `x,y ∈ [0,1]`, `width,height ∈ (0,1]`, `x+width ≤ 1`, `y+height ≤ 1` (sol üst orijin) |
| `regions[].detectionConfidence` | [0,1] |
| `regions[].categoryPredictions` | azalan sıralı, **en az 2** (top-2), `categoryId` ∈ `corba, ana_yemek, yardimci_yemek, tatli, yan_urun`, tekrar yok |
| `regions[].dishPredictions` | azalan sıralı, **en az 3** (top-3), `dishId` = `src/data/dishes.json` id'si veya `diger`, tekrar yok |

`diger` sınıfı: seçilen alt sınıflar dışındaki yemekler içindir. Olasılığı `dishPredictions` içinde normal bir giriş olarak gönderilir; baskınsa mobil `UNKNOWN_WITH_CATEGORY` ("Çorba — Yemek tanınamadı") üretir.

## Endpoint'ler

```bash
curl http://localhost:8000/v1/health
# {"status":"ok","modelLoaded":true,"modelName":"demo-standard-v1","modelVersion":"1.0.0-demo","schemaVersion":"1.0.0"}

curl http://localhost:8000/v1/model-info
# supportedCategories, supportedDishIds, recommendedThresholds (§5.2)

curl -X POST http://localhost:8000/v1/analyze-tray \
  -F "image=@tepsi.jpg;type=image/jpeg" -F "include_debug=false"
# 200: RawTrayInferenceResponse (bkz. sample_response.json)
```

Hata gövdesi her zaman `{"error": {"code": "...", "message": "Türkçe açıklama"}}`:

| HTTP | `code` | Ne zaman |
|---|---|---|
| 400 | `INVALID_IMAGE` | Dosya yok/bozuk/JPEG-PNG değil/çok büyük |
| 422→400 | `INVALID_IMAGE` | Form doğrulama hatası (ör. `image` alanı eksik) |
| 503 | `MODEL_NOT_READY` | Model yüklenmedi |
| 500 | `INTERNAL_ERROR` | Beklenmeyen hata |
| (400) | `IMAGE_TOO_BLURRY` | Sözleşmede tanımlı; bulanıklık ölçerseniz kullanın |

Mobil istemci 15 saniyede zaman aşımına uğrar; yanıtı bu sürenin altında tutun. Önerilen giriş: en uzun kenar ≤ 1280 px JPEG.

## Eşikler

Sunucu eşik uygulamaz. `/v1/model-info` içindeki `recommendedThresholds` (varsayılan: detectionMin 0.45, categoryMin 0.65, dishConfidentMin 0.72, ambiguityMinTop1 0.38, ambiguityMinTop2 0.25, ambiguityMaxMargin 0.15) yalnızca öneridir; mobilde **Ayarlar** ekranından uygulanabilir. Modelinizin kalibrasyonuna göre `RecommendedThresholds` varsayılanlarını güncelleyin ve raporda belgeleyin.

## Sınıf ID'leri ve yeni sınıf ekleme

Model çıktısındaki `dishId` değerleri `src/data/dishes.json` içindeki `id` ile **birebir** eşleşmelidir. Eşleşmeyen id mobilde `DISH_NOT_IN_DATABASE` ile `UNKNOWN_WITH_CATEGORY`'ye düşer (alerjen üretilmez). Bir yemeğin kategorisi `categoryId` ile çelişirse `CATEGORY_DISH_MISMATCH` olur.

Yeni sınıf eklemek için:

1. `src/data/dishes.json`: yeni `DishRecord` (`id`, `nameTr`, `categoryId`, `visuallySimilarDishIds`, `ingredients`).
2. `src/data/ingredients.json`: eksik malzemeleri ekleyin.
3. `src/data/ingredientAllergens.json`: yeni alerjenli malzemeler için eşleme + `basisNoteTr`.
4. **En az 2 farklı kaynak** (`sources[]`: ad, URL, `accessedAt`); kaynaklar arasında değişen malzemelere `isOptionalOrSourceVariant: true` ve `foundInSourceIndices` (0 tabanlı kaynak indeksleri) yazın.
5. `fastapi_stub.py` içindeki `SUPPORTED_DISH_IDS` listesini güncelleyin.
6. Depo kökünde `npm test` çalıştırın (şema + ≥2 kaynak + bütünlük testleri).

## Mobil uygulamayı sunucuya bağlama

- Ayarlar → Model Bağlantısı → **REST API**, adres `http://<sunucu-ip>:8000`, "Bağlantıyı Test Et" (`/v1/health`); veya `.env`: `EXPO_PUBLIC_INFERENCE_MODE=rest_api`, `EXPO_PUBLIC_API_BASE_URL=http://<ip>:8000`. Ayarlar'da kaydedilen değer `.env`'yi geçer.
- Telefon ve sunucu **aynı Wi-Fi ağında** olmalı. IP bulma: macOS `ipconfig getifaddr en0`, Linux `hostname -I`, Windows `ipconfig`. `localhost`/`127.0.0.1` telefondan sunucuyu göstermez.
- Sunucuyu `--host 0.0.0.0` ile başlatın; güvenlik duvarında 8000 portuna izin verin. Düz `http` kullanıldığı için okul/misafir ağlarındaki "istemci izolasyonu" bağlantıyı engelleyebilir (kişisel hotspot çözüm olur).
- Sözleşmeyi doğrulamak için: `pip install pytest httpx && pytest test_contract.py`.

## Gizlilik

Sunumlar (16–17.12.2026) tamamlanana kadar depo ve bu kod herkese açık bir yere yayınlanmaz.
