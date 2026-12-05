/** Hiyerarşik taksonomi: sabit 5 üst kategori (ARCHITECTURE_CONTRACT.md §3). */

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

/** Seed alt sınıfları dışındaki yemekler için özel sınıf kimliği. */
export const DIGER_DISH_ID = 'diger' as const;

/** categories.json satırı: üst kategori üst verisi. */
export interface CategoryMeta {
  id: UpperCategoryId;
  /** Türkçe etiket (örn. "Çorba"). */
  nameTr: string;
  /** Büyük harfli kaş metni kaynağı (örn. "Çorba"). */
  eyebrowTr: string;
  /** Kısa Türkçe açıklama. */
  descriptionTr: string;
  /** Listelerde görüntüleme sırası. */
  sortOrder: number;
}
