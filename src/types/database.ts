import type { UpperCategoryId } from './taxonomy';

/** Türk Gıda Kodeksi Ek-1 alerjen grubu kimliği (14 grup). */
export type AllergenId =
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

/** allergenGroups.json satırı. */
export interface AllergenGroup {
  id: AllergenId;
  /** TGK sıra numarası (1..14). */
  tgkCode: number;
  /** Tam ad (örn. "Gluten içeren tahıllar"). */
  nameTr: string;
  /** Kısa ad (örn. "Gluten"). */
  shortNameTr: string;
  /** Açıklama (örn. "Buğday, çavdar, arpa, yulaf ve türevleri"). */
  descriptionTr: string;
  /** lucide-react-native ikon adı (emoji yasak). */
  iconName: string;
}

/** ingredients.json satırı. */
export interface Ingredient {
  id: string;
  nameTr: string;
  /** Örn. "Tahıl", "Süt Ürünü", "Bakliyat". */
  categoryTr: string;
}

/** ingredientAllergens.json satırı: içerik–alerjen eşleştirmesi (yemeklerden bağımsız). */
export interface IngredientAllergenMapping {
  /** FK -> ingredients.json */
  ingredientId: string;
  /** FK -> allergenGroups.json */
  allergenId: AllergenId;
  /** Eşleştirme gerekçesi (örn. "Buğday türevi olduğu için gluten içerir"). */
  basisNoteTr: string;
}

/** Bir yemeğin reçetesindeki malzeme kaydı. */
export interface DishIngredientEntry {
  /** FK -> ingredients.json */
  ingredientId: string;
  /**
   * false: incelenen tüm temel tariflerde standart malzeme.
   * true: bazı kaynaklarda yer alan, bazılarında olmayan değişken malzeme.
   */
  isOptionalOrSourceVariant: boolean;
  /** Değişkense hangi kaynakta geçtiğini açıklayan not. */
  variantNoteTr?: string;
  /**
   * Değişken malzemenin yer aldığı kaynakların `DishRecord.sources` içindeki 0 tabanlı indeksleri.
   * isOptionalOrSourceVariant=true ise zorunludur; standart malzemeler tüm kaynaklarda kabul edilir.
   * Alerjen kesinliği bu alandan ALERJEN DÜZEYİNDE hesaplanır: bir alerjen her kaynakta en az bir
   * malzemeden tetikleniyorsa 'standard', yalnızca bazı kaynaklarda tetikleniyorsa 'source_variant'tır.
   */
  foundInSourceIndices?: number[];
}

/** Tarif kaynağı. */
export interface RecipeSource {
  sourceName: string;
  url: string;
  /** ISO tarih (örn. "2026-10-15"). */
  accessedAt: string;
  /** Bu kaynakta diğerlerinden farklı olarak bulunan alerjenli malzemeler. */
  notableDifferencesTr?: string;
}

/** dishes.json satırı. */
export interface DishRecord {
  id: string;
  nameTr: string;
  categoryId: UpperCategoryId;
  shortDescriptionTr: string;
  /** Görsel olarak karıştırılabilecek benzer yemek kimlikleri. */
  visuallySimilarDishIds: string[];
  ingredients: DishIngredientEntry[];
  /** En az 2 farklı kaynak zorunludur. */
  sources: RecipeSource[];
  /** Kaynaklar arası alerjen farkının özet uyarısı (varsa). */
  sourceDiscrepancySummaryTr?: string;
}

/** Çözümlenmiş tek alerjen uyarısı (reçete eşleştirmesinden türetilir). */
export interface ResolvedAllergenWarning {
  allergen: AllergenGroup;
  /** 'standard': tüm kaynaklarda ortak malzemeden; 'source_variant': kaynaklar arası farktan. */
  certaintyType: 'standard' | 'source_variant';
  /** Alerjeni tetikleyen malzemelerin Türkçe adları. */
  triggerIngredientsTr: string[];
  /** Hangi aday yemek(ler)den geldiği (AMBIGUOUS durumunda kritik). */
  fromDishNamesTr: string[];
  /** Kaynak farkı varsa açıklayıcı uyarı. */
  discrepancyNoteTr?: string;
  /**
   * Birleştirilmiş (AMBIGUOUS / tepsi özeti) uyarılarda her yemeğin kendi kesinlik katkısı.
   * Tek yemek raporunda tek eleman içerir. UI "Gluten → Şehriyeli Pilav (standart), Pirinç Pilavı
   * (bazı tariflerde)" ayrımını bu alandan gösterir.
   */
  contributions: AllergenContribution[];
}

/** Bir alerjen uyarısına tek bir yemeğin katkısı. */
export interface AllergenContribution {
  dishId: string;
  dishNameTr: string;
  certaintyType: 'standard' | 'source_variant';
  triggerIngredientsTr: string[];
  discrepancyNoteTr?: string;
}

/** Tek bir yemek için çözümlenmiş alerjen raporu. */
export interface ResolvedDishAllergenReport {
  dishId: string;
  dishNameTr: string;
  categoryId: UpperCategoryId;
  /** Model güveni [0.0, 1.0]. */
  confidence: number;
  allergens: ResolvedAllergenWarning[];
  /** Kaynaklar arası alerjen farkı var mı. */
  hasSourceDiscrepancy: boolean;
  sourceDiscrepancySummaryTr?: string;
}

/**
 * Bir bölge için alerjen çözümleme sonucu.
 * UNKNOWN ve UNKNOWN_WITH_CATEGORY durumlarında allergens daima boştur.
 */
export type RegionAllergenResolution =
  | {
      state: 'CONFIDENT';
      dish: ResolvedDishAllergenReport;
      allergens: ResolvedAllergenWarning[];
      requiresStaffConsultation: false;
    }
  | {
      state: 'AMBIGUOUS';
      candidates: [ResolvedDishAllergenReport, ResolvedDishAllergenReport];
      combinedAllergens: ResolvedAllergenWarning[];
      allergens: ResolvedAllergenWarning[];
      requiresStaffConsultation: true;
    }
  | {
      state: 'UNKNOWN_WITH_CATEGORY' | 'UNKNOWN';
      upperCategory: UpperCategoryId | null;
      allergens: [];
      requiresStaffConsultation: true;
    };
