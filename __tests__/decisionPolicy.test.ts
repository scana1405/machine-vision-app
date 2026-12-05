import {
  DEFAULT_THRESHOLDS,
  evaluateRegion,
  evaluateTray,
  validateThresholds,
} from '../src/services/decision/DecisionPolicyEngine';
import {
  MOCK_SCENARIO_EXPECTATIONS,
  MOCK_SCENARIO_ORDER,
  MOCK_SCENARIOS,
  assertMockScenariosValid,
} from '../src/services/inference/mockScenarios';
import type { ThresholdConfig } from '../src/types/decision';
import type { RawDetectedRegion, RawTrayInferenceResponse } from '../src/types/inference';
import type { UpperCategoryId } from '../src/types/taxonomy';

interface RegionOpts {
  regionId?: string;
  det?: number;
  cat?: [UpperCategoryId, number][];
  dishes: [string, number][];
}

function makeRegion({ regionId = 'reg_t', det = 0.9, cat = [['corba', 0.95], ['ana_yemek', 0.03]], dishes }: RegionOpts): RawDetectedRegion {
  return {
    regionId,
    bbox: { x: 0.1, y: 0.1, width: 0.3, height: 0.3 },
    detectionConfidence: det,
    categoryPredictions: cat.map(([categoryId, confidence]) => ({ categoryId, confidence })),
    dishPredictions: dishes.map(([dishId, confidence]) => ({ dishId, confidence })),
  };
}

const deepFreeze = <T>(obj: T): T => {
  if (obj && typeof obj === 'object') {
    Object.values(obj as Record<string, unknown>).forEach(deepFreeze);
    Object.freeze(obj);
  }
  return obj;
};

const two = (p1: number, p2: number): RawDetectedRegion =>
  makeRegion({ dishes: [['mercimek_corbasi', p1], ['ezogelin_corbasi', p2], ['yayla_corbasi', 0.01]] });

describe('gürültü filtresi', () => {
  it('detectionConfidence 0.44 -> null', () => {
    expect(evaluateRegion(makeRegion({ det: 0.44, dishes: [['a', 0.9], ['b', 0.05], ['c', 0.01]] }))).toBeNull();
  });
  it('detectionConfidence 0.45 -> değerlendirilir', () => {
    expect(evaluateRegion(makeRegion({ det: 0.45, dishes: [['a', 0.9], ['b', 0.05], ['c', 0.01]] }))).not.toBeNull();
  });
});

describe('UNKNOWN (üst kategori)', () => {
  const withPc1 = (pc1: number) =>
    makeRegion({ cat: [['corba', pc1], ['ana_yemek', 0.2]], dishes: [['a', 0.9], ['b', 0.05], ['c', 0.01]] });

  it('pc1 0.649 -> UNKNOWN, kategori null, aday yok', () => {
    const r = evaluateRegion(withPc1(0.649));
    expect(r?.state).toBe('UNKNOWN');
    expect(r?.reasonCode).toBe('LOW_CATEGORY_CONFIDENCE');
    expect(r?.upperCategory).toBeNull();
    expect(r?.candidates).toEqual([]);
  });
  it('pc1 0.65 -> UNKNOWN değil', () => {
    const r = evaluateRegion(withPc1(0.65));
    expect(r?.state).not.toBe('UNKNOWN');
    expect(r?.upperCategory).toBe('corba');
  });
  it('boş kategori tahmini -> UNKNOWN', () => {
    const r = evaluateRegion(makeRegion({ cat: [], dishes: [['a', 0.9], ['b', 0.05], ['c', 0.01]] }));
    expect(r?.state).toBe('UNKNOWN');
    expect(r?.upperCategory).toBeNull();
  });
});

describe('CONFIDENT sınırları', () => {
  it('p1 0.72 & p2 0.57 (fark 0.15) -> CONFIDENT', () => {
    const r = evaluateRegion(two(0.72, 0.57));
    expect(r?.state).toBe('CONFIDENT');
    expect(r?.reasonCode).toBe('CONFIDENT_MATCH');
    expect(r?.candidates.map((c) => c.dishId)).toEqual(['mercimek_corbasi']);
  });
  it('p1 0.87 & p2 0.72 (fark tam 0.15) -> CONFIDENT (narrow-margin değil, strong-second değil)', () => {
    const r = evaluateRegion(two(0.87, 0.72));
    expect(r?.state).toBe('CONFIDENT');
  });
  it('p1 0.719 -> CONFIDENT değil (güçlü ikinci aday varsa AMBIGUOUS_STRONG_SECOND)', () => {
    const r = evaluateRegion(two(0.719, 0.28));
    expect(r?.state).not.toBe('CONFIDENT');
    expect(r?.state).toBe('AMBIGUOUS');
    expect(r?.reasonCode).toBe('AMBIGUOUS_STRONG_SECOND');
  });
  it('p1 0.719, ikinci aday zayıf -> UNKNOWN_WITH_CATEGORY', () => {
    const r = evaluateRegion(two(0.719, 0.05));
    expect(r?.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(r?.reasonCode).toBe('LOW_DISH_CONFIDENCE');
  });
  it('fark 0.149 -> AMBIGUOUS (NARROW_MARGIN)', () => {
    const r = evaluateRegion(two(0.869, 0.72));
    expect(r?.state).toBe('AMBIGUOUS');
    expect(r?.reasonCode).toBe('AMBIGUOUS_NARROW_MARGIN');
  });
  it('yüksek güven, zayıf ikinci aday -> CONFIDENT ve tek aday', () => {
    const r = evaluateRegion(two(0.96, 0.02));
    expect(r?.state).toBe('CONFIDENT');
    expect(r?.candidates).toHaveLength(1);
    expect(r?.candidates[0]).toEqual({ dishId: 'mercimek_corbasi', confidence: 0.96 });
  });
});

describe('AMBIGUOUS', () => {
  it('0.48 / 0.44 -> [d1, d2] sıralı', () => {
    const r = evaluateRegion(
      makeRegion({ dishes: [['pirinc_pilavi', 0.48], ['sehriyeli_pilav', 0.44], ['bulgur_pilavi', 0.05]] }),
    );
    expect(r?.state).toBe('AMBIGUOUS');
    expect(r?.candidates.map((c) => c.dishId)).toEqual(['pirinc_pilavi', 'sehriyeli_pilav']);
    expect(r?.candidates.map((c) => c.confidence)).toEqual([0.48, 0.44]);
  });
  it('STRONG_SECOND: p1 0.60, p2 0.30 -> AMBIGUOUS', () => {
    const r = evaluateRegion(two(0.6, 0.3));
    expect(r?.state).toBe('AMBIGUOUS');
    expect(r?.reasonCode).toBe('AMBIGUOUS_STRONG_SECOND');
    expect(r?.candidates).toHaveLength(2);
  });
  it('p1 0.60, p2 0.249 -> UNKNOWN_WITH_CATEGORY (zorunlu atama yok)', () => {
    const r = evaluateRegion(two(0.6, 0.249));
    expect(r?.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(r?.reasonCode).toBe('LOW_DISH_CONFIDENCE');
    expect(r?.candidates).toEqual([]);
    expect(r?.upperCategory).toBe('corba');
  });
  it('p2 tam 0.25 sınırı -> AMBIGUOUS', () => {
    expect(evaluateRegion(two(0.6, 0.25))?.state).toBe('AMBIGUOUS');
  });
  it('AMBIGUOUS iken diger ikinci aday sayılmaz', () => {
    const r = evaluateRegion(
      makeRegion({ dishes: [['mercimek_corbasi', 0.5], ['diger', 0.3], ['ezogelin_corbasi', 0.2]] }),
    );
    expect(r?.candidates.map((c) => c.dishId)).not.toContain('diger');
  });
});

describe('diger sınıfı ve düşük alt sınıf güveni', () => {
  it('diger 0.78 en üstte -> UNKNOWN_WITH_CATEGORY DIGER_DOMINANT, kategori korunur', () => {
    const r = evaluateRegion(
      makeRegion({ dishes: [['diger', 0.78], ['mercimek_corbasi', 0.09], ['ezogelin_corbasi', 0.06]] }),
    );
    expect(r?.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(r?.reasonCode).toBe('DIGER_DOMINANT');
    expect(r?.upperCategory).toBe('corba');
    expect(r?.candidates).toEqual([]);
  });
  it('diger 0.30 ve bilinen 0.35 -> LOW_DISH_CONFIDENCE', () => {
    const r = evaluateRegion(
      makeRegion({ dishes: [['mercimek_corbasi', 0.35], ['diger', 0.3], ['ezogelin_corbasi', 0.2]] }),
    );
    expect(r?.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(r?.reasonCode).toBe('LOW_DISH_CONFIDENCE');
    expect(r?.upperCategory).toBe('corba');
  });
  it('UNKNOWN_WITH_CATEGORY için reasonTr Türkçe ve boş değil', () => {
    const r = evaluateRegion(two(0.3, 0.2));
    expect(r?.reasonTr.length).toBeGreaterThan(10);
  });
});

describe('girdi sıralama ve değişmezlik', () => {
  it('sıralanmamış girdi doğru sıralanır, girdi mutate edilmez', () => {
    const region = deepFreeze(
      makeRegion({
        cat: [['ana_yemek', 0.03], ['corba', 0.95]],
        dishes: [['yayla_corbasi', 0.01], ['ezogelin_corbasi', 0.44], ['mercimek_corbasi', 0.48]],
      }),
    );
    const snapshot = JSON.stringify(region);
    let r: ReturnType<typeof evaluateRegion> = null;
    expect(() => {
      r = evaluateRegion(region);
    }).not.toThrow();
    expect(JSON.stringify(region)).toBe(snapshot);
    expect(r).not.toBeNull();
    const result = r as unknown as NonNullable<ReturnType<typeof evaluateRegion>>;
    expect(result.upperCategory).toBe('corba');
    expect(result.upperCategoryConfidence).toBe(0.95);
    expect(result.candidates.map((c) => c.dishId)).toEqual(['mercimek_corbasi', 'ezogelin_corbasi']);
  });
  it('sonuç bbox girdi ile aynı nesne değildir (kopya)', () => {
    const region = two(0.9, 0.02);
    const r = evaluateRegion(region);
    expect(r?.bbox).toEqual(region.bbox);
    expect(r?.bbox).not.toBe(region.bbox);
  });
  it('aynı girdi iki kez aynı sonucu verir (deterministik)', () => {
    expect(evaluateRegion(two(0.6, 0.3))).toEqual(evaluateRegion(two(0.6, 0.3)));
  });
});

describe('özel eşikler', () => {
  it('dishConfidentMin 0.9 ile 0.85 artık CONFIDENT değildir', () => {
    expect(evaluateRegion(two(0.85, 0.05))?.state).toBe('CONFIDENT');
    const custom: ThresholdConfig = { ...DEFAULT_THRESHOLDS, dishConfidentMin: 0.9 };
    expect(evaluateRegion(two(0.85, 0.05), custom)?.state).toBe('UNKNOWN_WITH_CATEGORY');
  });
  it('detectionMin özelleştirilebilir', () => {
    const custom: ThresholdConfig = { ...DEFAULT_THRESHOLDS, detectionMin: 0.95 };
    expect(evaluateRegion(two(0.96, 0.01), custom)).toBeNull();
  });
  it('categoryMin özelleştirilebilir', () => {
    const custom: ThresholdConfig = { ...DEFAULT_THRESHOLDS, categoryMin: 0.99 };
    expect(evaluateRegion(two(0.96, 0.01), custom)?.state).toBe('UNKNOWN');
  });
  it('DEFAULT_THRESHOLDS kontrat değerlerindedir ve dondurulmuştur', () => {
    expect(DEFAULT_THRESHOLDS).toEqual({
      detectionMin: 0.45,
      categoryMin: 0.65,
      dishConfidentMin: 0.72,
      ambiguityMinTop1: 0.38,
      ambiguityMinTop2: 0.25,
      ambiguityMaxMargin: 0.15,
    });
    expect(Object.isFrozen(DEFAULT_THRESHOLDS)).toBe(true);
  });
});

describe('validateThresholds', () => {
  it('varsayılan eşikler geçerli', () => {
    expect(validateThresholds({ ...DEFAULT_THRESHOLDS })).toEqual([]);
  });
  it.each([
    ['NaN', { detectionMin: NaN }],
    ['> 1', { categoryMin: 1.2 }],
    ['negatif', { dishConfidentMin: -0.1 }],
    ['Infinity', { ambiguityMaxMargin: Infinity }],
  ])('aralık dışı değer (%s) yakalanır', (_n, patch) => {
    const errors = validateThresholds({ ...DEFAULT_THRESHOLDS, ...patch });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((e) => e.length > 0)).toBe(true);
  });
  it('top2 > top1 yakalanır', () => {
    expect(validateThresholds({ ...DEFAULT_THRESHOLDS, ambiguityMinTop1: 0.3, ambiguityMinTop2: 0.4 }).length).toBeGreaterThan(0);
  });
  it('top1 > dishConfidentMin yakalanır', () => {
    expect(validateThresholds({ ...DEFAULT_THRESHOLDS, ambiguityMinTop1: 0.8, ambiguityMinTop2: 0.2 }).length).toBeGreaterThan(0);
  });
});

describe('evaluateTray', () => {
  it('elenen bölge kimliklerini ayrı döner', () => {
    const response: RawTrayInferenceResponse = {
      schemaVersion: '1.0.0',
      modelName: 'test',
      modelVersion: '1',
      inferenceTimeMs: 1,
      imageDimensions: { width: 100, height: 100 },
      regions: [
        { ...two(0.9, 0.02), regionId: 'a' },
        { ...two(0.9, 0.02), regionId: 'noise', detectionConfidence: 0.1 },
        { ...two(0.9, 0.02), regionId: 'b' },
      ],
    };
    const t = evaluateTray(response);
    expect(t.regions.map((r) => r.regionId)).toEqual(['a', 'b']);
    expect(t.discardedRegionIds).toEqual(['noise']);
  });
  it('boş bölge listesi', () => {
    const t = evaluateTray({
      schemaVersion: '1.0.0', modelName: 'x', modelVersion: '1', inferenceTimeMs: 0,
      imageDimensions: { width: 1, height: 1 }, regions: [],
    });
    expect(t).toEqual({ regions: [], discardedRegionIds: [] });
  });
});

describe('mock senaryoları', () => {
  it('assertMockScenariosValid fırlatmaz', () => {
    expect(() => assertMockScenariosValid()).not.toThrow();
  });

  it.each(MOCK_SCENARIO_ORDER.map((id) => [id] as const))('%s: evaluateTray beklentilerle birebir eşleşir', (id) => {
    const full: RawTrayInferenceResponse = {
      ...MOCK_SCENARIOS[id].response,
      inferenceTimeMs: 0,
      imageDimensions: { width: 1280, height: 960 },
    };
    const ev = evaluateTray(full);
    const actual: Record<string, string> = {};
    for (const r of ev.regions) actual[r.regionId] = r.state;
    for (const d of ev.discardedRegionIds) actual[d] = 'DISCARDED';
    expect(actual).toEqual(MOCK_SCENARIO_EXPECTATIONS[id]);
  });

  it('unknown_tray: corba üst kategorisi korunur; reg_2 UNKNOWN kategori null', () => {
    const full: RawTrayInferenceResponse = {
      ...MOCK_SCENARIOS.unknown_tray.response,
      inferenceTimeMs: 0,
      imageDimensions: { width: 1280, height: 960 },
    };
    const ev = evaluateTray(full);
    const soup = ev.regions.find((r) => r.regionId === 'reg_1');
    expect(soup?.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(soup?.upperCategory).toBe('corba');
    expect(soup?.candidates).toEqual([]);
    const main = ev.regions.find((r) => r.regionId === 'reg_2');
    expect(main?.state).toBe('UNKNOWN');
    expect(main?.upperCategory).toBeNull();
  });

  it('ambiguous_tray: pilav bölgesi iki aday içerir', () => {
    const full: RawTrayInferenceResponse = {
      ...MOCK_SCENARIOS.ambiguous_tray.response,
      inferenceTimeMs: 0,
      imageDimensions: { width: 1280, height: 960 },
    };
    const side = evaluateTray(full).regions.find((r) => r.regionId === 'reg_3');
    expect(side?.candidates.map((c) => c.dishId)).toEqual(['pirinc_pilavi', 'sehriyeli_pilav']);
  });
});
