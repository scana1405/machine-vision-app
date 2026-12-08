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

/** TGK alerjen grubu (sunucudan gelir). */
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

/** Sunucudan gelen çözümlenmiş malzeme satırı. */
export interface ResolvedDishIngredient {
  ingredientId: string;
  nameTr: string;
  /** true: bazı kaynaklarda yer alan, bazılarında olmayan değişken malzeme. */
  isOptionalOrSourceVariant: boolean;
  /** Değişkense hangi kaynakta geçtiğini açıklayan not. */
  variantNoteTr?: string;
  /** Malzeme bir TGK alerjen grubuyla eşleşiyor mu. */
  hasAllergen?: boolean;
  /** Eşleşen alerjen kısa adları (opsiyonel). */
  allergenShortNamesTr?: string[];
}

/** Tarif kaynağı (sunucudan gelir). */
export interface RecipeSource {
  sourceName: string;
  url: string;
  /** ISO tarih (örn. "2026-12-05"). */
  accessedAt: string;
  /** Bu kaynakta diğerlerinden farklı olarak bulunan alerjenli malzemeler. */
  notableDifferencesTr?: string;
}

/** Bir alerjen uyarısına tek bir yemeğin katkısı. */
export interface AllergenContribution {
  dishId: string;
  dishNameTr: string;
  certaintyType: 'standard' | 'source_variant';
  triggerIngredientsTr: string[];
  discrepancyNoteTr?: string;
}

/** Çözümlenmiş tek alerjen uyarısı (sunucudaki reçete veritabanından türetilir). */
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
  /** Birleştirilmiş (AMBIGUOUS / tepsi özeti) uyarılarda her yemeğin kendi kesinlik katkısı. */
  contributions: AllergenContribution[];
}

/** Tek bir yemek için sunucudan gelen tam detay + alerjen raporu. */
export interface ResolvedDishAllergenReport {
  dishId: string;
  dishNameTr: string;
  categoryId: UpperCategoryId;
  /** Model güveni [0.0, 1.0]. */
  confidence: number;
  shortDescriptionTr?: string;
  /** Yemeğin malzemeleri (sunucudan gelir). */
  ingredients: ResolvedDishIngredient[];
  /** Yemeğin reçete kaynakları (sunucudan gelir). */
  sources: RecipeSource[];
  /** Görsel olarak benzer yemek adları (sunucudan gelir). */
  visuallySimilarDishNamesTr?: string[];
  allergens: ResolvedAllergenWarning[];
  /** Kaynaklar arası alerjen farkı var mı. */
  hasSourceDiscrepancy: boolean;
  sourceDiscrepancySummaryTr?: string;
}

/**
 * Bir bölge için sunucudan gelen alerjen çözümleme sonucu.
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

/** GET /v1/catalog içinde dönen yemek öğesi. */
export interface CatalogDishItem {
  id: string;
  nameTr: string;
  categoryId: UpperCategoryId;
  shortDescriptionTr: string;
  visuallySimilarDishIds: string[];
  ingredients: ResolvedDishIngredient[];
  sources: RecipeSource[];
  allergens: ResolvedAllergenWarning[];
  sourceDiscrepancySummaryTr?: string;
}

/** GET /v1/catalog içinde dönen TGK alerjen grubu öğesi. */
export interface CatalogTgkGroupItem {
  group: AllergenGroup;
  ingredientNamesTr: string[];
  basisNotesTr: string[];
  dishCount: number;
}

/** GET /v1/catalog yanıtı (tüm katalog verisi sunucudan gelir). */
export interface BackendCatalogResponse {
  categories: {
    id: UpperCategoryId;
    nameTr: string;
    eyebrowTr: string;
    descriptionTr?: string;
    sortOrder?: number;
  }[];
  dishes: CatalogDishItem[];
  tgkGroups: CatalogTgkGroupItem[];
}
