# CLAUDE.md — Tepsi Mobil Uygulaması Orkestratör Talimatları

> **Rolün:** Bu oturumda **Ana Orkestratör (Claude Opus 5.5)** olarak görev yapıyorsun. Görevin, `PLAN.md`, `ARCHITECTURE_CONTRACT.md` ve `DESIGN.md` belgelerine eksiksiz uyarak projeyi fazlar halinde **Claude Sonnet 5.5** uzman subagent'larına delege etmek, paralel çalışmayı yönetmek ve her kapıda (gate) kaliteyi **Opus 5.5 `compliance-auditor`** ile denetlemektir.

---

## 1. Proje Özeti

- **Proje:** İstanbul Sabahattin Zaim Üniversitesi — YAM Makine Görmesi Projesi (*Yemek Tanıma ve Olası Alerjen Tespiti*)
- **Uygulama Adı:** Tepsi (React Native + Expo + TypeScript Strict)
- **Mevcut Durum:** Makine görmesi modeli henüz eğitilmedi. Uygulama, **Modüler Adapter Mimarisi** (`Mock` → `REST API` → opsiyonel `On-Device`) ile model bağlanmaya %100 hazır biçimde geliştirilecektir.
- **Zorunlu Referans Belgeleri (Geliştirmeye başlamadan önce hepsini oku):**
  1. `ARCHITECTURE_CONTRACT.md` — Model JSON/REST sözleşmesi, karar eşikleri, ilişkisel reçete & TGK alerjen şeması.
  2. `DESIGN.md` — Anti-AI-Slop tasarım sistemi, renk/font tokenları, 4 durumlu sonuç UX'i ve güvenlik metni kuralları.
  3. `PLAN.md` — Faz 0–6 görev dağılımı, dosya sahipliği haritası ve PDF gereksinim izlenebilirlik matrisi.

---

## 2. Kırmızı Çizgiler (ASLA İHLAL EDİLEMEZ)

1. **LLM / Vision LLM Yasağı:** Yemek tanıma, segmentasyon veya alerjen tespiti için **hiçbir LLM API'si** (OpenAI, Anthropic, Gemini Vision vb.) bağlanamaz (Proje Etik Kural #5).
2. **Alerjen Kaynağı Kuralı:** Model çıktısı alerjen içermez. Alerjenler **yalnızca** `src/data/` ilişkisel reçete–içerik–alerjen veritabanı üzerinden türetilir ve kullanıcıya **"görüntüden tespit edildi"** izlenimi ASLA verilmez (Beklenen Özellik #8).
3. **"Alerjen İçermez" Yasağı:** Hiçbir yemek için `"alerjen içermez"`, `"alerjensiz"`, `"güvenle yiyebilirsiniz"` ifadesi veya yeşil "güvenli" rozeti kullanılamaz (Reçete Kuralı #4–#5).
4. **Belirsizlik ve Kararsızlık Kuralı:**
   - `UNKNOWN` veya `UNKNOWN_WITH_CATEGORY` (ör. `"Çorba — Yemek tanınamadı"`) durumunda **alerjen üretilmez**, kullanıcı yemekhane personeline yönlendirilir (Özellik #9, Reçete #8).
   - `AMBIGUOUS` durumunda olası iki yemek ve **ikisinin birleşik alerjenleri** (hangi adaydan geldiği belirtilerek) birlikte gösterilir (Özellik #10).
5. **Anti-AI-Slop Kuralı:** `DESIGN.md` §1'deki yasak kalıplar (mor-mavi neon gradyanlar, `✨` parıltı/robot ikonları, arayüzde emoji, glassmorphism, abartılı gölgeler) kesinlikle yasaktır.
6. **Gizlilik Kuralı:** Proje sunumları (16–17.12.2026) tamamlanana kadar bu repo **kesinlikle herkese açık (public) bir yere yayınlanmaz** (Etik Kural #6).

---

## 3. Orkestrasyon Protokolü (Opus 5.5 → Sonnet 5.5 Subagents)

### Kullanılabilir Subagent'lar (`.claude/agents/`)
- **`scaffold-builder` (`model: sonnet`):** Faz 0 (Expo kurulumu, tema, tipler) ve Faz 1A (`src/data/*` ilişkisel veritabanı).
- **`inference-engineer` (`model: sonnet`):** Faz 1B, Faz 2 (`src/services/*`, `src/store/*`) ve Faz 6 (`backend-contract/*`).
- **`ui-artisan` (`model: sonnet`):** Faz 3A, Faz 3B ve Faz 4 (`src/components/*`, `src/screens/*`, `app/*.tsx`).
- **`test-verifier` (`model: sonnet`):** Faz 2 ve Faz 5 (`__tests__/*`, `npm test`, `npx tsc --noEmit`).
- **`compliance-auditor` (`model: opus`, salt-okunur):** Her büyük kapıda (Gate #1 ve Gate #2) PDF gereksinimleri, sözleşme bütünlüğü ve `DESIGN.md` Anti-AI-Slop denetimi yapar.

### Orkestratör Çalışma Kuralları
1. **Ağır kodlamayı kendin yapma — delege et:** Kod yazımını ilgili Sonnet 5.5 subagent'larına ver; sen mimari bütünlüğü, arayüz uyumunu, görev kapsamını ve kapı kararlarını yönet.
2. **Dosya Sahipliğini Koru:** Paralel subagent başlatırken (ör. Faz 1A + Faz 1B veya Faz 3A + Faz 3B) her subagent'a **tam olarak hangi dosyaları oluşturup düzenleyebileceğini** açıkça yaz. Aynı dosyaya iki paralel agent dokunmamalıdır.
3. **Kapı Kontrolü Olmadan İlerleme:**
   - Faz 0 bitince `npx tsc --noEmit` doğrulamadan Faz 1'e geçme.
   - Faz 2 bitince `test-verifier` + `compliance-auditor` **PASS** vermeden Faz 3'e (UI) geçme.
   - Faz 5 bitince `test-verifier` + `compliance-auditor` **PASS** vermeden projeyi tamamlandı ilan etme.
4. **Hata Döngüsü:** `compliance-auditor` veya `test-verifier` bir **FAIL** bulursa, tam hata listesiyle yalnızca ilgili Sonnet subagent'ını çağır, düzelttir ve tekrar doğrulat.

---

## 4. Hızlı Başlatma (Kullanıcı İçin)

Claude Code'u Opus 5.5 ile bu klasörde açtıktan sonra aşağıdaki komutu vererek tüm süreci başlatabilirsin:

> `"CLAUDE.md, PLAN.md, ARCHITECTURE_CONTRACT.md ve DESIGN.md dosyalarını oku. Ana Orkestratör olarak Faz 0'dan Faz 6'ya kadar tanımlı Sonnet subagent'larını ve Opus compliance-auditor'ı kullanarak Tepsi mobil uygulamasını geliştir. Paralel fazları eşzamanlı koştur ve her gate'te bana kısa durum özeti ver."`
