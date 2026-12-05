import {
  buildTrayAllergenSummary,
  mergeAllergenWarnings,
  reconcileWithDatabase,
  resolveDishAllergens,
  resolveRegionAllergens,
} from '../src/services/allergen/AllergenResolverService';
import {
  allergenGroups,
  dishes,
  getAllergenById,
  getDishById,
  ingredientAllergens,
  ingredients,
} from '../src/data';
import type { DishCandidate, EvaluatedRegion } from '../src/types/decision';
import type { RegionAllergenResolution, ResolvedAllergenWarning } from '../src/types/database';
import type { UpperCategoryId } from '../src/types/taxonomy';

const deepFreeze = <T>(obj: T): T => {
  if (obj && typeof obj === 'object') {
    Object.values(obj as Record<string, unknown>).forEach(deepFreeze);
    Object.freeze(obj);
  }
  return obj;
};

function makeRegion(
  state: EvaluatedRegion['state'],
  candidates: DishCandidate[],
  upperCategory: UpperCategoryId | null,
): EvaluatedRegion {
  return {
    regionId: 'reg_t',
    bbox: { x: 0.1, y: 0.1, width: 0.3, height: 0.3 },
    detectionConfidence: 0.9,
    state,
    upperCategory,
    upperCategoryConfidence: 0.9,
    candidates,
    reasonCode: 'LOW_DISH_CONFIDENCE',
    reasonTr: 'test',
  };
}

const ids = (list: ResolvedAllergenWarning[]): string[] => list.map((w) => w.allergen.id);
const find = (list: ResolvedAllergenWarning[], id: string): ResolvedAllergenWarning | undefined =>
  list.find((w) => w.allergen.id === id);

const ALL_DISH_IDS = dishes.map((d) => d.id);
const CATEGORIES: (UpperCategoryId | null)[] = [null, 'corba', 'ana_yemek', 'yardimci_yemek', 'tatli', 'yan_urun'];

describe('Değişmez: UNKNOWN bölgeleri alerjen üretmez', () => {
  it('12 yemek (veritabanı) mevcut', () => {
    expect(ALL_DISH_IDS).toHaveLength(12);
  });

  const unknownStates = ['UNKNOWN', 'UNKNOWN_WITH_CATEGORY'] as const;

  describe.each(ALL_DISH_IDS)('yemek %s', (dishId) => {
    it.each(unknownStates)('%s: candidates dolu gelse bile alerjen yok', (state) => {
      for (const cat of CATEGORIES) {
        for (const candidates of [
          [],
          [{ dishId, confidence: 0.9 }],
          [
            { dishId, confidence: 0.5 },
            { dishId: ALL_DISH_IDS[0] as string, confidence: 0.4 },
          ],
        ]) {
          const res = resolveRegionAllergens(makeRegion(state, candidates, cat));
          expect(res.state).toBe(state);
          expect(res.allergens).toEqual([]);
          expect(res.allergens.length).toBe(0);
          expect(res.requiresStaffConsultation).toBe(true);
          expect('dish' in res).toBe(false);
          expect('combinedAllergens' in res).toBe(false);
        }
      }
    });
  });

  it('upperCategory korunur', () => {
    const res = resolveRegionAllergens(makeRegion('UNKNOWN_WITH_CATEGORY', [], 'corba'));
    expect(res).toMatchObject({ upperCategory: 'corba' });
  });

  it('reconcile UNKNOWN* bölgeleri değiştirmez', () => {
    const r = makeRegion('UNKNOWN', [], null);
    expect(reconcileWithDatabase(r)).toBe(r);
  });
});

describe('resolveDishAllergens', () => {
  it('bilinmeyen id -> null', () => {
    expect(resolveDishAllergens('yok_boyle_yemek', 0.9)).toBeNull();
    expect(resolveDishAllergens('diger', 0.9)).toBeNull();
  });

  it('pirinc_pilavi: Gluten source_variant (arpa şehriye yalnızca bazı tariflerde), Süt standard', () => {
    const r = resolveDishAllergens('pirinc_pilavi', 0.9);
    expect(r).not.toBeNull();
    const gluten = find(r!.allergens, 'gluten');
    expect(gluten?.certaintyType).toBe('source_variant');
    expect(gluten?.triggerIngredientsTr).toEqual(['Arpa şehriye']);
    expect(gluten?.discrepancyNoteTr).toBeTruthy();
    const milk = find(r!.allergens, 'milk');
    expect(milk?.certaintyType).toBe('standard');
    expect(milk?.triggerIngredientsTr).toEqual(['Tereyağı']);
    expect(milk?.fromDishNamesTr).toEqual(['Pirinç Pilavı']);
    expect(r!.confidence).toBe(0.9);
    expect(r!.dishId).toBe('pirinc_pilavi');
  });

  it('sehriyeli_pilav: Gluten standard (arpa şehriye)', () => {
    const r = resolveDishAllergens('sehriyeli_pilav', 0.8)!;
    const g = find(r.allergens, 'gluten');
    expect(g?.certaintyType).toBe('standard');
    expect(g?.triggerIngredientsTr).toContain('Arpa şehriye');
  });

  it('mercimek_corbasi: Gluten ve Kereviz standard (bulyon [0,1] + et suyu [2]); Süt source_variant + not', () => {
    const r = resolveDishAllergens('mercimek_corbasi', 0.9)!;
    expect(find(r.allergens, 'gluten')?.certaintyType).toBe('standard');
    const milk = find(r.allergens, 'milk')!;
    expect(milk.certaintyType).toBe('source_variant');
    expect(milk.discrepancyNoteTr).toBeTruthy();
    const celery = find(r.allergens, 'celery')!;
    expect(celery).toBeDefined();
    expect(celery.certaintyType).toBe('standard');
    expect(r.hasSourceDiscrepancy).toBe(true);
    expect(r.sourceDiscrepancySummaryTr).toBeTruthy();
  });

  it('ezogelin / kazandibi / sutlac: Gluten standard (her kaynakta farklı malzemeden de olsa)', () => {
    for (const id of ['ezogelin_corbasi', 'kazandibi', 'sutlac']) {
      expect({ id, c: find(resolveDishAllergens(id, 0.9)!.allergens, 'gluten')?.certaintyType }).toEqual({
        id,
        c: 'standard',
      });
    }
  });

  it('tavuk_sote: Süt source_variant', () => {
    const r = resolveDishAllergens('tavuk_sote', 0.9)!;
    expect(find(r.allergens, 'milk')?.certaintyType).toBe('source_variant');
  });

  it('etli_nohut: Gluten source_variant', () => {
    const r = resolveDishAllergens('etli_nohut', 0.9)!;
    expect(find(r.allergens, 'gluten')?.certaintyType).toBe('source_variant');
  });

  it('baklava: tree_nuts/gluten/milk/sulphites standard; eggs ve soybeans source_variant', () => {
    const r = resolveDishAllergens('baklava', 0.9)!;
    const cert = Object.fromEntries(r.allergens.map((w) => [w.allergen.id, w.certaintyType]));
    expect(cert).toEqual({
      gluten: 'standard',
      eggs: 'source_variant',
      soybeans: 'source_variant',
      milk: 'standard',
      tree_nuts: 'standard',
      sulphites: 'standard',
    });
  });

  it('ezogelin: Kereviz source_variant (yalnızca MEB et suyundan), not dolu', () => {
    const celery = find(resolveDishAllergens('ezogelin_corbasi', 0.9)!.allergens, 'celery')!;
    expect(celery.certaintyType).toBe('source_variant');
    expect(celery.triggerIngredientsTr).toEqual([ingredients.find((i) => i.id === 'et_suyu')!.nameTr]);
    expect((celery.discrepancyNoteTr ?? '').trim()).not.toBe('');
  });

  it.each(['yayla_corbasi', 'pirinc_pilavi', 'sehriyeli_pilav'])('%s: Kereviz uyarısı üretilir', (id) => {
    expect(find(resolveDishAllergens(id, 0.9)!.allergens, 'celery')).toBeDefined();
  });

  it('tek yemek raporunda contributions tek elemanlıdır ve üst düzeyle tutarlıdır', () => {
    for (const id of ALL_DISH_IDS) {
      const r = resolveDishAllergens(id, 0.9)!;
      for (const w of r.allergens) {
        expect(w.contributions).toHaveLength(1);
        expect(w.contributions[0]).toMatchObject({
          dishId: id,
          dishNameTr: r.dishNameTr,
          certaintyType: w.certaintyType,
        });
        expect(w.contributions[0]?.triggerIngredientsTr).toEqual(w.triggerIngredientsTr);
      }
    }
  });

  it('aynı alerjen hem standart hem değişken malzemeden: standard öncelikli, tek kayıt', () => {
    // yayla_corbasi: Süt = yoğurt/tereyağı (standart) + süt (değişken)
    const r = resolveDishAllergens('yayla_corbasi', 0.9)!;
    const milks = r.allergens.filter((w) => w.allergen.id === 'milk');
    expect(milks).toHaveLength(1);
    expect(milks[0]?.certaintyType).toBe('standard');
    expect(milks[0]?.triggerIngredientsTr).toEqual(expect.arrayContaining(['Yoğurt', 'Tereyağı', 'Süt']));
    // kazandibi: Süt = süt (standart) + tereyağı (değişken)
    const k = resolveDishAllergens('kazandibi', 0.9)!;
    expect(k.allergens.filter((w) => w.allergen.id === 'milk')).toHaveLength(1);
    expect(find(k.allergens, 'milk')?.certaintyType).toBe('standard');
  });

  it.each(ALL_DISH_IDS)('%s: tgkCode sıralı, alerjen başına tek kayıt, gerçek AllergenGroup', (dishId) => {
    const r = resolveDishAllergens(dishId, 0.9)!;
    const codes = r.allergens.map((w) => w.allergen.tgkCode);
    expect(codes).toEqual([...codes].sort((a, b) => a - b));
    expect(new Set(ids(r.allergens)).size).toBe(r.allergens.length);
    for (const w of r.allergens) {
      expect(allergenGroups).toContainEqual(w.allergen);
      expect(w.allergen).toBe(getAllergenById(w.allergen.id));
      expect(w.fromDishNamesTr).toEqual([r.dishNameTr]);
      expect(w.triggerIngredientsTr.length).toBeGreaterThan(0);
      if (w.certaintyType === 'source_variant') expect(w.discrepancyNoteTr).toBeTruthy();
    }
  });
});

/**
 * Bağımsız oracle (çözümleyici koduna bakmadan, ham tablolardan): alerjen standarttır <=>
 * standart bir malzeme tetikliyor VEYA her kaynak indeksi için o indeksi foundInSourceIndices'te
 * taşıyan tetikleyici değişken malzeme var. Aksi halde source_variant.
 */
function oracleCertainty(dishId: string): Map<string, { certainty: 'standard' | 'source_variant'; names: string[] }> {
  const dish = getDishById(dishId)!;
  const byAllergen = new Map<string, { std: string[]; vars: { name: string; idx: number[] }[] }>();
  for (const entry of dish.ingredients) {
    const ing = ingredients.find((i) => i.id === entry.ingredientId);
    expect(ing).toBeDefined();
    for (const m of ingredientAllergens.filter((x) => x.ingredientId === entry.ingredientId)) {
      const e = byAllergen.get(m.allergenId) ?? { std: [], vars: [] };
      if (entry.isOptionalOrSourceVariant) e.vars.push({ name: ing!.nameTr, idx: entry.foundInSourceIndices ?? [] });
      else e.std.push(ing!.nameTr);
      byAllergen.set(m.allergenId, e);
    }
  }
  const out = new Map<string, { certainty: 'standard' | 'source_variant'; names: string[] }>();
  for (const [id, e] of byAllergen) {
    const standard = e.std.length > 0 || dish.sources.every((_, i) => e.vars.some((v) => v.idx.includes(i)));
    out.set(id, {
      certainty: standard ? 'standard' : 'source_variant',
      names: [...new Set([...e.std, ...e.vars.map((v) => v.name)])],
    });
  }
  return out;
}

describe('Veritabanı tutarlılık oracle (bağımsız join, alerjen düzeyinde kesinlik)', () => {
  it.each(ALL_DISH_IDS)('%s: beklenen alerjen kümesi ve kesinlik çözümleyici ile aynı', (dishId) => {
    const expected = oracleCertainty(dishId);
    const actual = resolveDishAllergens(dishId, 1)!.allergens;
    expect(ids(actual).sort()).toEqual([...expected.keys()].sort());
    for (const w of actual) {
      const e = expected.get(w.allergen.id)!;
      expect({ a: w.allergen.id, c: w.certaintyType }).toEqual({ a: w.allergen.id, c: e.certainty });
      expect([...w.triggerIngredientsTr].sort()).toEqual([...e.names].sort());
    }
  });

  it.each(ALL_DISH_IDS)('%s: her kaynakta bulunan alerjen standard olmalı (genel oracle)', (dishId) => {
    const dish = getDishById(dishId)!;
    const actual = resolveDishAllergens(dishId, 1)!.allergens;
    for (const w of actual) {
      const triggerEntries = dish.ingredients.filter((e) =>
        ingredientAllergens.some((m) => m.ingredientId === e.ingredientId && m.allergenId === w.allergen.id),
      );
      const inEverySource = dish.sources.every((_, i) =>
        triggerEntries.some((e) => !e.isOptionalOrSourceVariant || (e.foundInSourceIndices ?? []).includes(i)),
      );
      expect({ dishId, a: w.allergen.id, std: w.certaintyType === 'standard' }).toEqual({
        dishId,
        a: w.allergen.id,
        std: inEverySource,
      });
    }
  });

  it('beklenen kesinlik tablosu (veri ile teyitli)', () => {
    const cert = (dish: string, a: string): string | undefined =>
      find(resolveDishAllergens(dish, 1)!.allergens, a)?.certaintyType;
    expect(cert('ezogelin_corbasi', 'gluten')).toBe('standard');
    expect(cert('kazandibi', 'gluten')).toBe('standard');
    expect(cert('sutlac', 'gluten')).toBe('standard');
    expect(cert('mercimek_corbasi', 'gluten')).toBe('standard');
    expect(cert('mercimek_corbasi', 'milk')).toBe('source_variant');
    expect(cert('mercimek_corbasi', 'celery')).toBe('standard');
    expect(cert('ezogelin_corbasi', 'celery')).toBe('source_variant');
    expect(cert('yayla_corbasi', 'celery')).toBe('source_variant');
    expect(cert('pirinc_pilavi', 'celery')).toBe('source_variant');
    expect(cert('sehriyeli_pilav', 'celery')).toBe('standard');
    expect(cert('pirinc_pilavi', 'milk')).toBe('standard');
    expect(cert('pirinc_pilavi', 'gluten')).toBe('source_variant');
    expect(cert('sehriyeli_pilav', 'gluten')).toBe('standard');
    expect(cert('tavuk_sote', 'milk')).toBe('source_variant');
  });
});

describe('AMBIGUOUS', () => {
  const region = makeRegion(
    'AMBIGUOUS',
    [
      { dishId: 'pirinc_pilavi', confidence: 0.48 },
      { dishId: 'sehriyeli_pilav', confidence: 0.44 },
    ],
    'yardimci_yemek',
  );

  it('aday sırası korunur, birleşik alerjenler kaynağı belirtir', () => {
    const res = resolveRegionAllergens(region);
    expect(res.state).toBe('AMBIGUOUS');
    if (res.state !== 'AMBIGUOUS') throw new Error('beklenmeyen durum');
    expect(res.candidates.map((c) => c.dishId)).toEqual(['pirinc_pilavi', 'sehriyeli_pilav']);
    expect(res.candidates.map((c) => c.confidence)).toEqual([0.48, 0.44]);
    const gluten = find(res.combinedAllergens, 'gluten')!;
    expect(gluten.certaintyType).toBe('standard');
    expect([...gluten.fromDishNamesTr].sort()).toEqual(['Pirinç Pilavı', 'Şehriyeli Pilav']);
    const byDish = Object.fromEntries(gluten.contributions.map((c) => [c.dishId, c]));
    expect(Object.keys(byDish).sort()).toEqual(['pirinc_pilavi', 'sehriyeli_pilav']);
    expect(byDish['sehriyeli_pilav']).toMatchObject({
      dishNameTr: 'Şehriyeli Pilav',
      certaintyType: 'standard',
      triggerIngredientsTr: ['Arpa şehriye'],
    });
    expect(byDish['sehriyeli_pilav']?.discrepancyNoteTr).toBeUndefined();
    expect(byDish['pirinc_pilavi']?.certaintyType).toBe('source_variant');
    expect((byDish['pirinc_pilavi']?.discrepancyNoteTr ?? '').trim()).not.toBe('');
    expect(find(res.combinedAllergens, 'milk')?.fromDishNamesTr).toEqual(['Pirinç Pilavı', 'Şehriyeli Pilav']);
    expect(res.allergens).toEqual(res.combinedAllergens);
    expect(res.requiresStaffConsultation).toBe(true);
  });
});

describe('CONFIDENT', () => {
  it('requiresStaffConsultation false, allergens === dish.allergens', () => {
    const res = resolveRegionAllergens(makeRegion('CONFIDENT', [{ dishId: 'baklava', confidence: 0.9 }], 'tatli'));
    expect(res.state).toBe('CONFIDENT');
    if (res.state !== 'CONFIDENT') throw new Error('beklenmeyen durum');
    expect(res.requiresStaffConsultation).toBe(false);
    expect(res.allergens).toBe(res.dish.allergens);
    expect(res.dish.dishId).toBe('baklava');
  });
});

describe('mergeAllergenWarnings', () => {
  const gluten = getAllergenById('gluten')!;
  const mk = (
    certaintyType: 'standard' | 'source_variant',
    dish: string,
    note?: string,
  ): ResolvedAllergenWarning => ({
    allergen: gluten,
    certaintyType,
    triggerIngredientsTr: ['X'],
    fromDishNamesTr: [dish],
    ...(note ? { discrepancyNoteTr: note } : {}),
    contributions: [
      {
        dishId: dish.toLowerCase(),
        dishNameTr: dish,
        certaintyType,
        triggerIngredientsTr: ['X'],
        ...(note ? { discrepancyNoteTr: note } : {}),
      },
    ],
  });

  it('standard + source_variant -> standard; contributions aday bazlı korunur', () => {
    const merged = mergeAllergenWarnings([[mk('source_variant', 'A', 'not')], [mk('standard', 'B')]]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.certaintyType).toBe('standard');
    expect(merged[0]?.fromDishNamesTr).toEqual(['A', 'B']);
    expect(merged[0]?.contributions.map((c) => [c.dishNameTr, c.certaintyType])).toEqual([
      ['A', 'source_variant'],
      ['B', 'standard'],
    ]);
  });

  it('iki source_variant -> source_variant ve notlar birleşir', () => {
    const merged = mergeAllergenWarnings([[mk('source_variant', 'A', 'n1')], [mk('source_variant', 'B', 'n2')]]);
    expect(merged[0]?.certaintyType).toBe('source_variant');
    expect(merged[0]?.discrepancyNoteTr).toBe('n1 n2');
  });

  it('aynı dishId iki kez gelirse contributions tekilleşir', () => {
    const merged = mergeAllergenWarnings([[mk('standard', 'A')], [mk('standard', 'A')]]);
    expect(merged[0]?.contributions).toHaveLength(1);
    expect(merged[0]?.fromDishNamesTr).toEqual(['A']);
  });

  it('girdiyi mutate etmez', () => {
    const input = deepFreeze([[mk('source_variant', 'A', 'n1')], [mk('standard', 'B', 'n2')]]);
    const snapshot = JSON.stringify(input);
    expect(() => mergeAllergenWarnings(input)).not.toThrow();
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('boş girdi -> []', () => {
    expect(mergeAllergenWarnings([])).toEqual([]);
    expect(mergeAllergenWarnings([[], []])).toEqual([]);
  });

  it('tgkCode sıralı çıktı', () => {
    const milk = getAllergenById('milk')!;
    const merged = mergeAllergenWarnings([
      [
        {
          allergen: milk,
          certaintyType: 'standard',
          triggerIngredientsTr: ['S'],
          fromDishNamesTr: ['A'],
          contributions: [{ dishId: 'a', dishNameTr: 'A', certaintyType: 'standard', triggerIngredientsTr: ['S'] }],
        },
      ],
      [mk('standard', 'B')],
    ]);
    expect(ids(merged)).toEqual(['gluten', 'milk']);
  });
});

describe('reconcileWithDatabase', () => {
  it.each([
    ['CONFIDENT', [{ dishId: 'yok_yemek', confidence: 0.9 }]],
    [
      'AMBIGUOUS',
      [
        { dishId: 'pirinc_pilavi', confidence: 0.48 },
        { dishId: 'yok_yemek', confidence: 0.44 },
      ],
    ],
  ] as const)('%s + DB dışı dishId -> UNKNOWN_WITH_CATEGORY', (state, candidates) => {
    const region = makeRegion(state, [...candidates], 'yardimci_yemek');
    const out = reconcileWithDatabase(region);
    expect(out.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(out.candidates).toEqual([]);
    expect(out.upperCategory).toBe('yardimci_yemek');
    const res = resolveRegionAllergens(out);
    expect(res.allergens).toEqual([]);
    expect(res.requiresStaffConsultation).toBe(true);
  });

  it('DISH_NOT_IN_DATABASE reasonCode', () => {
    const out = reconcileWithDatabase(makeRegion('CONFIDENT', [{ dishId: 'yok_yemek', confidence: 0.9 }], 'corba'));
    expect(out.reasonCode).toBe('DISH_NOT_IN_DATABASE');
  });

  it('CATEGORY_DISH_MISMATCH: corba + sutlac CONFIDENT -> UNKNOWN_WITH_CATEGORY, candidates [], upperCategory corba', () => {
    const out = reconcileWithDatabase(makeRegion('CONFIDENT', [{ dishId: 'sutlac', confidence: 0.9 }], 'corba'));
    expect(out.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(out.candidates).toEqual([]);
    expect(out.upperCategory).toBe('corba');
    expect(out.reasonCode).toBe('CATEGORY_DISH_MISMATCH');
    expect(out.reasonTr.length).toBeGreaterThan(0);
    const res = resolveRegionAllergens(out);
    expect(res.allergens).toEqual([]);
    expect(res.requiresStaffConsultation).toBe(true);
  });

  it('CATEGORY_DISH_MISMATCH: AMBIGUOUS içinde bir aday farklı kategoride -> aynı sonuç', () => {
    for (const cands of [
      [
        { dishId: 'pirinc_pilavi', confidence: 0.48 },
        { dishId: 'sutlac', confidence: 0.44 },
      ],
      [
        { dishId: 'sutlac', confidence: 0.48 },
        { dishId: 'pirinc_pilavi', confidence: 0.44 },
      ],
    ]) {
      const out = reconcileWithDatabase(makeRegion('AMBIGUOUS', cands, 'yardimci_yemek'));
      expect(out.state).toBe('UNKNOWN_WITH_CATEGORY');
      expect(out.candidates).toEqual([]);
      expect(out.upperCategory).toBe('yardimci_yemek');
      expect(out.reasonCode).toBe('CATEGORY_DISH_MISMATCH');
    }
  });

  it('resolveRegionAllergens DB dışı CONFIDENT için doğrudan da alerjen üretmez', () => {
    const res = resolveRegionAllergens(makeRegion('CONFIDENT', [{ dishId: 'yok_yemek', confidence: 0.9 }], 'corba'));
    expect(res.allergens).toEqual([]);
    expect(res.requiresStaffConsultation).toBe(true);
  });

  it('geçerli bölge aynen döner', () => {
    const r = makeRegion('CONFIDENT', [{ dishId: 'baklava', confidence: 0.9 }], 'tatli');
    expect(reconcileWithDatabase(r)).toBe(r);
  });
});

describe('buildTrayAllergenSummary', () => {
  it('yalnızca CONFIDENT ve AMBIGUOUS katkı verir', () => {
    const conf = resolveRegionAllergens(makeRegion('CONFIDENT', [{ dishId: 'baklava', confidence: 0.9 }], 'tatli'));
    const unk = resolveRegionAllergens(makeRegion('UNKNOWN', [{ dishId: 'mercimek_corbasi', confidence: 0.9 }], null));
    const unkCat = resolveRegionAllergens(
      makeRegion('UNKNOWN_WITH_CATEGORY', [{ dishId: 'yayla_corbasi', confidence: 0.9 }], 'corba'),
    );
    const summary = buildTrayAllergenSummary([conf, unk, unkCat]);
    expect(summary).toEqual(buildTrayAllergenSummary([conf]));
    expect(find(summary, 'sesame')).toBeUndefined();
  });

  it('yalnızca UNKNOWN* -> []', () => {
    const list: RegionAllergenResolution[] = [
      resolveRegionAllergens(makeRegion('UNKNOWN', [], null)),
      resolveRegionAllergens(makeRegion('UNKNOWN_WITH_CATEGORY', [], 'corba')),
    ];
    expect(buildTrayAllergenSummary(list)).toEqual([]);
    expect(buildTrayAllergenSummary([])).toEqual([]);
  });
});
