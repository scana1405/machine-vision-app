/** Uygulama kimliği ve sabit güvenlik metinleri (DESIGN.md §4.D, §4.E, §5, §6). */

export const appName = 'Tepsijen';

export const subtitle = 'İZÜ Yemekhane · Reçete Tabanlı Alerjen Rehberi';

/** Kurum ve proje bilgisi. */
export const institution = {
  universityTr: 'İstanbul Sabahattin Zaim Üniversitesi',
  projectTr: 'YAM Makine Görmesi Projesi',
  topicTr: 'Yemek Tanıma ve Olası Alerjen Tespiti',
} as const;

/** Her sonuç ekranında zorunlu kalıcı bilgilendirme notu (§4.E). */
export const resultsDisclaimerTr =
  'Bu ekrandaki alerjen uyarıları görüntüden doğrudan tespit edilmemiştir; tanınan yemeğin kaynaklı reçete veritabanı ile eşleştirilmesiyle üretilen bilgilendirme amaçlı uyarılardır. Yemekhane reçeteleri ve çapraz bulaşma riski değişebileceğinden kesin tıbbi güvence niteliği taşımaz.';

/** Kayıtlı reçetede TGK alerjeni bulunmadığında gösterilen nötr kutu metni (§4.D.1). */
export const noneListedNoticeTr =
  'Kayıtlı temel reçetede TGK alerjen eşleşmesi bulunmadı. Bu bilgi kesin güvence değildir; çapraz bulaşma ve mutfak farkları için yemekhane personeline danışınız.';

/** UNKNOWN_WITH_CATEGORY durumunda ana başlık (örn. "Çorba — Yemek tanınamadı"). */
export const unknownWithCategoryTitleTr = (categoryNameTr: string): string =>
  `${categoryNameTr} — Yemek tanınamadı`;

/** UNKNOWN_WITH_CATEGORY durumu yönlendirme kartı başlığı. */
export const unknownGuidanceTitleTr = 'Alerjen Bilgisi Üretilemedi';

/** UNKNOWN_WITH_CATEGORY durumu yönlendirme kartı metni (§4.D.3). */
export const unknownWithCategoryBodyTr = (categoryNameTr: string): string =>
  `Bu yemek kayıtlı sınıflar arasında yeterli güvenle tanımlanamadı (üst kategori: ${categoryNameTr}). Güvenliğiniz için tahmin yürütülmemiştir; lütfen tüketmeden önce yemekhane personeline danışınız.`;

/** UNKNOWN durumu başlığı (§4.D.4). */
export const unknownTitleTr = 'Yemek Tanınamadı / Belirsiz';

/** UNKNOWN durumu gövde metni: üst kategori eşiği dahi geçilemedi (§4.D.4). */
export const unknownBodyTr =
  'Üst kategori güven eşiği dahi geçilemedi; bu nedenle alerjen bilgisi üretilmedi. Lütfen tüketmeden önce yemekhane personeline danışınız. Daha net bir açıdan, tepsinin tamamı görünecek şekilde yeniden fotoğraf çekmeyi deneyebilirsiniz.';

/** Tanınamayan yemekler için zorunlu tek satır yönlendirme (§6). */
export const staffConsultationTr =
  'Yemek tanınamadı — alerjen bilgisi üretilmedi, yemekhane personeline danışınız';

/** Alerjen listesi başlığı: DESIGN.md §6.2 zorunlu ifade 1. */
export const recipeBasedAllergensLabelTr = 'Reçete eşleştirmesine göre olası alerjenler';

/** Kaynaklar arası değişken alerjen etiketi: DESIGN.md §6.2 zorunlu ifade 2. */
export const sourceVariantLabelTr = 'Bazı tarif kaynaklarında yer alan değişken alerjen';

/** Kayıtlı reçetede TGK alerjeni eşleşmediğinde kısa etiket: DESIGN.md §6.2 zorunlu ifade 3. */
export const noneListedShortTr = 'Kayıtlı temel reçetede TGK alerjeni eşleşmedi (kesin güvence değildir)';

/** Tanınamayan yemek için kısa personel yönlendirmesi: DESIGN.md §6.2 zorunlu ifade 4 (staffConsultationTr ile aynı metin). */
export const unknownStaffShortTr = staffConsultationTr;

/** Tepsi geneli özet şeridi kaynak etiketi (§4.B). */
export const derivedFromRecipeLabelTr = 'Reçete veritabanından türetildi';

/** Kaynak etiketine dokununca açılan açıklama modalı metni (§4.B). */
export const derivedFromRecipeModalTr =
  'Alerjenler görüntüden doğrudan tespit edilmemiştir. Model yalnızca yemeği tanımaya çalışır; olası alerjenler, tanınan yemeğin kayıtlı reçetesindeki malzemelerin Türk Gıda Kodeksi alerjen gruplarıyla eşleştirilmesiyle üretilir.';

/** AMBIGUOUS durumu uyarı başlığı (§4.D.2). */
export const ambiguousHeaderTr =
  'Görsel Benzerlik — Kesin Sonuç Değildir. Model aşağıdaki iki yemek arasında kararsız kaldı.';

/** Ana ekran çekim ipucu (§5 Ekran 1). */
export const captureHintTr =
  'En doğru ayrıştırma için tepsinin tamamı görünecek şekilde, tepeden veya en fazla 45° açı ile çekiniz.';

/** Kamera ekranı üst bilgi hapı metni (§5 Ekran 2). */
export const cameraPillTr = 'Tepsinin tamamını kadraja alın · Tepeden veya ≤45°';

/** Ayarlar ekranı akademik şeffaflık künyesi (§5 Ekran 6). */
export const academicTransparencyTr =
  'Bu uygulamada yemek tanıma, bölge ayrıştırma veya alerjen çıkarımı için herhangi bir büyük dil modeli (LLM) ya da görsel dil modeli kullanılmaz. Sistem yalnızca bilgisayarlı görü modeli ve ilişkisel reçete–içerik–alerjen veritabanından oluşur.';

/** AMBIGUOUS durumunda personel yönlendirmesi (alerjen bilgisi üretildi ama yemek kesinleşmedi). */
export const ambiguousStaffConsultationTr =
  'Yemek kesin olarak belirlenemedi; yukarıdaki olası alerjenler iki adayın birleşimidir. Tüketmeden önce yemekhane personeline danışınız.';

/**
 * Tepsi özeti boşken ve tepside hiç tanınan (CONFIDENT/AMBIGUOUS) bölge yokken gösterilir.
 * Eşleşme bulunmadı anlamına gelmez: bilgi ÜRETİLMEDİ.
 */
export const noRecognizedDishSummaryTr =
  'Tanınan yemek olmadığı için alerjen bilgisi üretilmedi — yemekhane personeline danışınız.';
