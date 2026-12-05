import type {
  DecisionReasonCode,
  DecisionState,
  DishCandidate,
  EvaluatedRegion,
  ThresholdConfig,
  TrayEvaluation,
} from '../../types/decision';
import type { RawDetectedRegion, RawTrayInferenceResponse } from '../../types/inference';

/** Varsayılan eşikler (ARCHITECTURE_CONTRACT.md §6.1). */
export const DEFAULT_THRESHOLDS: Readonly<ThresholdConfig> = Object.freeze({
  detectionMin: 0.45,
  categoryMin: 0.65,
  dishConfidentMin: 0.72,
  ambiguityMinTop1: 0.38,
  ambiguityMinTop2: 0.25,
  ambiguityMaxMargin: 0.15,
});

const EPS = 1e-9;
const gte = (a: number, b: number): boolean => a >= b - EPS;
const lt = (a: number, b: number): boolean => !gte(a, b);
const pct = (v: number): string => `%${Math.round(v * 100)}`;

/** Eşik yapılandırmasının tutarlılığını denetler; Türkçe hata listesi döner (boş = geçerli). */
export function validateThresholds(t: ThresholdConfig): string[] {
  const errors: string[] = [];
  const labels: Record<keyof ThresholdConfig, string> = {
    detectionMin: 'Tespit eşiği',
    categoryMin: 'Kategori eşiği',
    dishConfidentMin: 'Yemek kesinlik eşiği',
    ambiguityMinTop1: 'Kararsızlık 1. aday alt sınırı',
    ambiguityMinTop2: 'Kararsızlık 2. aday alt sınırı',
    ambiguityMaxMargin: 'Kararsızlık marjı',
  };
  (Object.keys(labels) as (keyof ThresholdConfig)[]).forEach((key) => {
    const v = t[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) {
      errors.push(`${labels[key]} 0 ile 1 arasında olmalıdır.`);
    }
  });
  if (t.ambiguityMinTop2 > t.ambiguityMinTop1) {
    errors.push('2. aday alt sınırı, 1. aday alt sınırından büyük olamaz.');
  }
  if (t.ambiguityMinTop1 > t.dishConfidentMin) {
    errors.push('Kararsızlık 1. aday alt sınırı, yemek kesinlik eşiğinden büyük olamaz.');
  }
  return errors;
}

/**
 * Tek bir bölgeyi §6.2 kurallarına göre değerlendirir. Saf ve deterministiktir.
 * Dönüş null ise bölge gürültü olarak elenmiştir.
 */
export function evaluateRegion(
  region: RawDetectedRegion,
  thresholds: Readonly<ThresholdConfig> = DEFAULT_THRESHOLDS,
): EvaluatedRegion | null {
  const t = thresholds;

  if (lt(region.detectionConfidence, t.detectionMin)) return null;

  const cats = [...region.categoryPredictions].sort((a, b) => b.confidence - a.confidence);
  const dishes = [...region.dishPredictions].sort((a, b) => b.confidence - a.confidence);
  const best = cats[0];
  const pc1 = best ? best.confidence : 0;
  const pd = dishes.find((d) => d.dishId === 'diger')?.confidence ?? 0;
  const known = dishes.filter((d) => d.dishId !== 'diger');
  const first = known[0];
  const second = known[1];
  const p1 = first ? first.confidence : 0;
  const p2 = second ? second.confidence : 0;

  const make = (
    state: DecisionState,
    reasonCode: DecisionReasonCode,
    reasonTr: string,
    candidates: DishCandidate[],
    upper: boolean,
  ): EvaluatedRegion => ({
    regionId: region.regionId,
    bbox: { ...region.bbox },
    detectionConfidence: region.detectionConfidence,
    state,
    upperCategory: upper && best ? best.categoryId : null,
    upperCategoryConfidence: pc1,
    candidates,
    reasonCode,
    reasonTr,
  });

  if (!best || lt(pc1, t.categoryMin)) {
    return make(
      'UNKNOWN',
      'LOW_CATEGORY_CONFIDENCE',
      `Üst kategori güveni ${pct(pc1)} < τ_cat ${pct(t.categoryMin)}; kategori belirlenemedi.`,
      [],
      false,
    );
  }

  if (pd >= p1 && gte(pd, t.ambiguityMinTop1)) {
    return make(
      'UNKNOWN_WITH_CATEGORY',
      'DIGER_DOMINANT',
      `"Diğer" sınıfı baskın (${pct(pd)} ≥ en iyi bilinen yemek ${pct(p1)}, eşik ${pct(t.ambiguityMinTop1)}); yemek tanınamadı.`,
      [],
      true,
    );
  }
  if (lt(p1, t.ambiguityMinTop1)) {
    return make(
      'UNKNOWN_WITH_CATEGORY',
      'LOW_DISH_CONFIDENCE',
      `En iyi yemek güveni ${pct(p1)} < alt sınır ${pct(t.ambiguityMinTop1)}; yemek tanınamadı.`,
      [],
      true,
    );
  }

  if (first && second) {
    const pair: DishCandidate[] = [
      { dishId: first.dishId, confidence: p1 },
      { dishId: second.dishId, confidence: p2 },
    ];
    if (gte(p1, t.ambiguityMinTop1) && gte(p2, t.ambiguityMinTop2) && lt(p1 - p2, t.ambiguityMaxMargin)) {
      return make(
        'AMBIGUOUS',
        'AMBIGUOUS_NARROW_MARGIN',
        `İki aday birbirine yakın: ${pct(p1)} ve ${pct(p2)}, fark ${pct(p1 - p2)} < δ_ambig ${pct(t.ambiguityMaxMargin)}.`,
        pair,
        true,
      );
    }
    if (lt(p1, t.dishConfidentMin) && gte(p2, t.ambiguityMinTop2)) {
      return make(
        'AMBIGUOUS',
        'AMBIGUOUS_STRONG_SECOND',
        `En iyi aday ${pct(p1)} < τ_dish ${pct(t.dishConfidentMin)} ve güçlü ikinci aday var (${pct(p2)} ≥ ${pct(t.ambiguityMinTop2)}).`,
        pair,
        true,
      );
    }
  }

  if (lt(p1, t.dishConfidentMin)) {
    return make(
      'UNKNOWN_WITH_CATEGORY',
      'LOW_DISH_CONFIDENCE',
      `En iyi yemek güveni ${pct(p1)} < τ_dish ${pct(t.dishConfidentMin)} ve güçlü ikinci aday yok; zorunlu atama yapılmadı.`,
      [],
      true,
    );
  }

  if (first && gte(p1, t.dishConfidentMin) && gte(p1 - p2, t.ambiguityMaxMargin)) {
    return make(
      'CONFIDENT',
      'CONFIDENT_MATCH',
      `Yemek güveni ${pct(p1)} ≥ τ_dish ${pct(t.dishConfidentMin)} ve ikinci adayla fark ${pct(p1 - p2)} ≥ δ_ambig ${pct(t.ambiguityMaxMargin)}.`,
      [{ dishId: first.dishId, confidence: p1 }],
      true,
    );
  }

  return make(
    'UNKNOWN_WITH_CATEGORY',
    'LOW_DISH_CONFIDENCE',
    `Eşikler bu bölge için kesin bir karar üretmedi (en iyi aday ${pct(p1)}); yemek tanınamadı.`,
    [],
    true,
  );
}

/** Tüm tepsiyi değerlendirir; elenen bölge kimliklerini ayrıca döner. */
export function evaluateTray(
  response: RawTrayInferenceResponse,
  thresholds: Readonly<ThresholdConfig> = DEFAULT_THRESHOLDS,
): TrayEvaluation {
  const regions: EvaluatedRegion[] = [];
  const discardedRegionIds: string[] = [];
  for (const raw of response.regions) {
    const evaluated = evaluateRegion(raw, thresholds);
    if (evaluated) regions.push(evaluated);
    else discardedRegionIds.push(raw.regionId);
  }
  return { regions, discardedRegionIds };
}
