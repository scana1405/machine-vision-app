import type { NormalizedBoundingBox } from './inference';
import type { UpperCategoryId } from './taxonomy';

/** Bir bölge için kullanıcıya gösterilecek 4 karar durumundan biri. */
export type DecisionState =
  | 'CONFIDENT'
  | 'AMBIGUOUS'
  | 'UNKNOWN_WITH_CATEGORY'
  | 'UNKNOWN';

/** Karar politikası eşikleri (ARCHITECTURE_CONTRACT.md §6.1). */
export interface ThresholdConfig {
  /** Bölge tespiti minimum güven eşiği — altı gürültü olarak elenir. Varsayılan: 0.45 */
  detectionMin: number;
  /** Üst kategori kabul eşiği (τ_cat). Varsayılan: 0.65 */
  categoryMin: number;
  /** Tekil kesin yemek kararı için top-1 eşiği (τ_dish). Varsayılan: 0.72 */
  dishConfidentMin: number;
  /** Kararsızlık (top-2) değerlendirmesi için top-1 alt sınırı. Varsayılan: 0.38 */
  ambiguityMinTop1: number;
  /** Kararsızlık için ikinci adayın minimum olasılığı. Varsayılan: 0.25 */
  ambiguityMinTop2: number;
  /** |p1 - p2| bu değerden küçükse model kararsız sayılır (δ_ambig). Varsayılan: 0.15 */
  ambiguityMaxMargin: number;
}

/** Karar sonrası aday yemek ve güveni. */
export interface DishCandidate {
  /** dishes.json içindeki kanonik yemek kimliği. */
  dishId: string;
  /** [0.0, 1.0] arası güven skoru. */
  confidence: number;
}

/** Kararın hangi kuraldan çıktığını belirten makine okunur kod. */
export type DecisionReasonCode =
  | 'CONFIDENT_MATCH'
  | 'AMBIGUOUS_NARROW_MARGIN'
  | 'AMBIGUOUS_STRONG_SECOND'
  | 'DIGER_DOMINANT'
  | 'LOW_DISH_CONFIDENCE'
  | 'LOW_CATEGORY_CONFIDENCE'
  /** Model üst kategorisi ile aday yemeğin veritabanı kategorisi çelişiyor (ör. ÇORBA · Sütlaç). */
  | 'CATEGORY_DISH_MISMATCH'
  /** Model reçete veritabanında kaydı olmayan bir yemek kimliği döndürdü. */
  | 'DISH_NOT_IN_DATABASE'
  /** Karar durumu ile alerjen çözümü tutarsız çıktı; güvenlik koruması bölgeyi tanınamadı durumuna düşürdü. */
  | 'CONSISTENCY_GUARD';

/** Karar politikası motorunun bir bölge için ürettiği değerlendirme. */
export interface EvaluatedRegion {
  /** Bölge kimliği (örn. "reg_1"). */
  regionId: string;
  /** Normalize sınırlayıcı kutu. */
  bbox: NormalizedBoundingBox;
  /** Bölge tespit güveni [0.0, 1.0]. */
  detectionConfidence: number;
  /** Karar durumu. */
  state: DecisionState;
  /** Üst kategori; UNKNOWN durumunda null. */
  upperCategory: UpperCategoryId | null;
  /** En iyi üst kategorinin güveni (pc1). */
  upperCategoryConfidence: number;
  /** UNKNOWN* → [], AMBIGUOUS → [d1, d2], CONFIDENT → [d1]. */
  candidates: DishCandidate[];
  /** Karar nedeni kodu. */
  reasonCode: DecisionReasonCode;
  /** Şeffaf, eşik değerlerini içeren Türkçe açıklama. */
  reasonTr: string;
}

/** Tüm tepsinin karar çıktısı. */
export interface TrayEvaluation {
  /** Eşiği geçen ve değerlendirilen bölgeler. */
  regions: EvaluatedRegion[];
  /** Gürültü filtresiyle elenen bölge kimlikleri. */
  discardedRegionIds: string[];
}
