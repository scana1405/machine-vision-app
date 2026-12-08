/** Hiyerarşik taksonomi: sabit 5 üst kategori. */

/** Üst kategori kanonik kimliği. */
export type UpperCategoryId =
  | 'corba'
  | 'ana_yemek'
  | 'yardimci_yemek'
  | 'tatli'
  | 'yan_urun';

/** Tüm üst kategori kimlikleri (sabit sıra). */
export const UPPER_CATEGORY_IDS: readonly UpperCategoryId[] = [
  'corba',
  'ana_yemek',
  'yardimci_yemek',
  'tatli',
  'yan_urun',
] as const;

/** Üst kategori üst verisi (sunucudan veya UI etiket fallback'inden). */
export interface CategoryMeta {
  id: UpperCategoryId;
  /** Türkçe etiket (örn. "Çorba"). */
  nameTr: string;
  /** Büyük harfli kaş metni (örn. "ÇORBA"). */
  eyebrowTr: string;
  /** Kısa Türkçe açıklama. */
  descriptionTr?: string;
  /** Listelerde görüntüleme sırası. */
  sortOrder?: number;
}

/** 5 sabit üst kategori için yalnızca UI etiket fallback haritası (veritabanı değildir). */
export const UPPER_CATEGORY_LABELS_TR: Record<UpperCategoryId, { nameTr: string; eyebrowTr: string }> = {
  corba: { nameTr: 'Çorba', eyebrowTr: 'ÇORBA' },
  ana_yemek: { nameTr: 'Ana Yemek', eyebrowTr: 'ANA YEMEK' },
  yardimci_yemek: { nameTr: 'Yardımcı Yemek', eyebrowTr: 'YARDIMCI YEMEK' },
  tatli: { nameTr: 'Tatlı', eyebrowTr: 'TATLI' },
  yan_urun: { nameTr: 'Yan Ürün', eyebrowTr: 'YAN ÜRÜN' },
};
