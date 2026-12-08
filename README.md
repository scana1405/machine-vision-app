# Tepsijen — Yemek Tanıma ve Olası Alerjen Tespiti (Mobil Uygulama)

İstanbul Sabahattin Zaim Üniversitesi (İZÜ) **YAM Makine Görmesi Projesi** kapsamında geliştirilmiş React Native + Expo (TypeScript) mobil uygulamasıdır.

> **Gizlilik:** Proje sunumları tamamlanana kadar bu kaynak kod herkese açık ortamlarda yayınlanmaz.

## Genel Mimari

Uygulama **sunucu tabanlı ince istemci (thin-client)** olarak çalışır:
- Kullanıcı yemekhane tepsisinin fotoğrafını kamera ile çeker veya galeriden seçer.
- Görüntü ön işlenerek (EXIF yönlendirme düzeltmesi + yeniden boyutlandırma) FastAPI sunucusuna (`POST /v1/analyze-tray`) gönderilir.
- Tepsideki yemek bölgelerinin ayrıştırılması (YOLO11m), karar politikası (`CONFIDENT`, `AMBIGUOUS`, `UNKNOWN_WITH_CATEGORY`, `UNKNOWN`) ve reçete–malzeme–TGK alerjen eşleştirmesi sunucuda yapılır.
- Mobil uygulama dönen JSON yanıtını Zod şemasıyla doğrular (tanınamayan yemeklerde alerjen üretilmemesi garantisi dahil) ve etkileşimli tepsi kanvası ile 4 durumlu detay panelinde gösterir.
- **Reçete ve TGK Rehberi** ekranı yemek ve alerjen listesini sunucudaki `GET /v1/dishes` uç noktasından alır.

## Klasör Yapısı

```text
app/                  Expo Router ekran girişleri (index, camera, results, catalog, settings)
assets/               Uygulama ikonları (icon.png, adaptive-icon.png)
plugins/              Android HTTP/HTTPS yapılandırma eklentisi (withCleartextTraffic.js)
src/components/       Tepsi kanvası, 4 durumlu detay panelleri, alerjen rozetleri, katalog
src/screens/          Ana ekran, Kamera, Analiz Sonuçları, Reçete Rehberi, Sunucu Ayarları
src/services/         REST API istemcisi, Zod şemaları, görüntü ön işleme, yerel ayar depolama
src/store/            Zustand durum yönetimi
src/theme/            Renk, tipografi, yerleşim ve sabit bilgilendirme metinleri
src/types/            TypeScript sözleşme tipleri
__tests__/            Jest birim ve güvenlik metni testleri
tepsijen-release.apk  Derlenmiş Android kurulum dosyası (arm64-v8a)
```

## Kurulum ve Çalıştırma

### Hazır APK ile (Android)
1. `tepsijen-release.apk` dosyasını Android telefona kurun.
2. Backend sunucusunu (`hasan--d-vecem/backend/baslat.cmd`) başlatın.
3. Uygulamada sağ üstteki **Ayarlar** ekranından sunucu adresini (`http://<sunucu-ip>:8000` veya `https://...`) girip **Kaydet** ve **Bağlantıyı Test Et** düğmesine basın.

### Geliştirme Ortamı
```bash
npm install
npm test            # Jest testleri
npm run typecheck   # TypeScript kontrolü
npx expo start      # Geliştirme sunucusu
```

## Etik ve Güvenlik İlkeleri

- **LLM kullanılmaz:** Yemek tanıma, bölge ayrıştırma veya alerjen çıkarımı için hiçbir büyük dil modeli (LLM) veya görsel dil modeli API'si kullanılmaz.
- **Reçete tabanlı bilgilendirme:** Alerjen uyarıları görüntüden doğrudan tespit edilmez; tanınan yemeğin sunucudaki kaynaklı reçete veritabanıyla eşleştirilmesiyle üretilir. Kesin tıbbi güvence veya "alerjen içermez" iddiası verilmez.
- **Tanınamayan yemekler:** Yeterli güvene ulaşmayan veya kayıtlı sınıflar dışındaki yemeklerde zorunlu sınıfa atama yapılmaz, alerjen üretilmez ve kullanıcı yemekhane personeline yönlendirilir.
