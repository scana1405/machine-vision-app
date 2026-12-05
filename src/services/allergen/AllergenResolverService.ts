/**
 * Alerjen çözümleyici: alerjenler YALNIZCA src/data/ ilişkisel tablolarından türetilir.
 * Model çıktısı alerjen taşımaz. Saf modül (react-native / expo importu yok).
 */
import {
  getAllergenById,
  getCategoryById,
  getDishById,
  getIngredientById,
  getMappingsForIngredient,
} from '../../data';
import type {
  AllergenContribution,
  AllergenGroup,
  DishIngredientEntry,
  RegionAllergenResolution,
  ResolvedAllergenWarning,
  ResolvedDishAllergenReport,
} from '../../types/database';
import type { EvaluatedRegion } from '../../types/decision';

const unique = (items: string[]): string[] => Array.from(new Set(items));

interface VariantTrigger {
  entry: DishIngredientEntry;
  name: string;
}

interface AllergenAcc {
  allergen: AllergenGroup;
  standard: string[];
  variants: VariantTrigger[];
}

/**
 * Bir yemeği reçetesi üzerinden TGK alerjenlerine çözer; DB'de yoksa null.
 *
 * Kesinlik ALERJEN DÜZEYİNDE hesaplanır: standart bir malzeme alerjeni tetikliyorsa 'standard';
 * aksi halde her tarif kaynağında (dish.sources indeksi) alerjeni tetikleyen en az bir değişken
 * malzeme bulunuyorsa 'standard', yoksa 'source_variant'. `foundInSourceIndices` bulunmayan
 * değişken malzeme hiçbir kaynağı kapsamaz sayılır (temkinli).
 */
export function resolveDishAllergens(
  dishId: string,
  confidence: number,
): ResolvedDishAllergenReport | null {
  const dish = getDishById(dishId);
  if (!dish) return null;

  const acc = new Map<string, AllergenAcc>();

  for (const entry of dish.ingredients) {
    const ingredient = getIngredientById(entry.ingredientId);
    const name = ingredient?.nameTr ?? entry.ingredientId;
    for (const mapping of getMappingsForIngredient(entry.ingredientId)) {
      const allergen = getAllergenById(mapping.allergenId);
      if (!allergen) continue;
      let a = acc.get(allergen.id);
      if (!a) {
        a = { allergen, standard: [], variants: [] };
        acc.set(allergen.id, a);
      }
      if (entry.isOptionalOrSourceVariant) a.variants.push({ entry, name });
      else a.standard.push(name);
    }
  }

  const sourceCount = dish.sources.length;
  const coveredByAllSources = (variants: VariantTrigger[]): boolean => {
    if (sourceCount === 0) return false;
    for (let i = 0; i < sourceCount; i += 1) {
      if (!variants.some((v) => v.entry.foundInSourceIndices?.includes(i) === true)) return false;
    }
    return true;
  };

  let hasVariantWarning = false;
  const allergens: ResolvedAllergenWarning[] = Array.from(acc.values())
    .map((a): ResolvedAllergenWarning => {
      const isStandard = a.standard.length > 0 || coveredByAllSources(a.variants);
      const certaintyType = isStandard ? 'standard' : 'source_variant';
      const triggerIngredientsTr = unique([...a.standard, ...a.variants.map((v) => v.name)]);
      const contribution: AllergenContribution = {
        dishId: dish.id,
        dishNameTr: dish.nameTr,
        certaintyType,
        triggerIngredientsTr,
      };
      const warning: ResolvedAllergenWarning = {
        allergen: a.allergen,
        certaintyType,
        triggerIngredientsTr: [...triggerIngredientsTr],
        fromDishNamesTr: [dish.nameTr],
        contributions: [contribution],
      };
      if (!isStandard) {
        hasVariantWarning = true;
        const notes = unique(
          a.variants.map((v) => v.entry.variantNoteTr).filter((n): n is string => Boolean(n)),
        );
        const note = notes.length > 0 ? notes.join(' ') : dish.sourceDiscrepancySummaryTr;
        if (note) {
          warning.discrepancyNoteTr = note;
          contribution.discrepancyNoteTr = note;
        }
      }
      return warning;
    })
    .sort((x, y) => x.allergen.tgkCode - y.allergen.tgkCode);

  const report: ResolvedDishAllergenReport = {
    dishId: dish.id,
    dishNameTr: dish.nameTr,
    categoryId: dish.categoryId,
    confidence,
    allergens,
    hasSourceDiscrepancy: hasVariantWarning || Boolean(dish.sourceDiscrepancySummaryTr),
  };
  if (dish.sourceDiscrepancySummaryTr) {
    report.sourceDiscrepancySummaryTr = dish.sourceDiscrepancySummaryTr;
  }
  return report;
}

/**
 * Alerjen listelerini alerjen kimliğine göre birleştirir (girdiyi değiştirmez).
 * contributions dishId'ye göre tekilleştirilir (sıra korunur); üst düzey certaintyType,
 * herhangi bir katkı 'standard' ise 'standard'dır; liste alanları contributions'tan türetilir.
 */
export function mergeAllergenWarnings(
  lists: ResolvedAllergenWarning[][],
): ResolvedAllergenWarning[] {
  const groups = new Map<string, { allergen: AllergenGroup; contributions: AllergenContribution[] }>();

  for (const list of lists) {
    for (const w of list) {
      let g = groups.get(w.allergen.id);
      if (!g) {
        g = { allergen: w.allergen, contributions: [] };
        groups.set(w.allergen.id, g);
      }
      for (const c of w.contributions) {
        if (g.contributions.some((x) => x.dishId === c.dishId)) continue;
        g.contributions.push({
          ...c,
          triggerIngredientsTr: [...c.triggerIngredientsTr],
        });
      }
    }
  }

  const result: ResolvedAllergenWarning[] = [];
  for (const g of groups.values()) {
    const anyStandard = g.contributions.some((c) => c.certaintyType === 'standard');
    const warning: ResolvedAllergenWarning = {
      allergen: g.allergen,
      certaintyType: anyStandard ? 'standard' : 'source_variant',
      triggerIngredientsTr: unique(g.contributions.flatMap((c) => c.triggerIngredientsTr)),
      fromDishNamesTr: unique(g.contributions.map((c) => c.dishNameTr)),
      contributions: g.contributions,
    };
    if (!anyStandard) {
      const notes = unique(
        g.contributions.map((c) => c.discrepancyNoteTr).filter((n): n is string => Boolean(n)),
      );
      if (notes.length > 0) warning.discrepancyNoteTr = notes.join(' ');
    }
    result.push(warning);
  }
  return result.sort((a, b) => a.allergen.tgkCode - b.allergen.tgkCode);
}

/**
 * Karar sonrası uzlaştırma (§6.2 Kural 7). Adaylardan biri DB'de yoksa DISH_NOT_IN_DATABASE,
 * adayın DB kategorisi bölgenin üst kategorisiyle çelişiyorsa CATEGORY_DISH_MISMATCH ile
 * UNKNOWN_WITH_CATEGORY'ye düşürür; uydurma alerjen üretilmez.
 */
export function reconcileWithDatabase(region: EvaluatedRegion): EvaluatedRegion {
  if (region.state !== 'CONFIDENT' && region.state !== 'AMBIGUOUS') return region;

  const missing = region.candidates.find((c) => !getDishById(c.dishId));
  if (missing) {
    return {
      ...region,
      state: 'UNKNOWN_WITH_CATEGORY',
      candidates: [],
      reasonCode: 'DISH_NOT_IN_DATABASE',
      reasonTr: `Model '${missing.dishId}' sınıfını döndürdü ancak reçete veritabanında kaydı yok; tahmin yürütülmedi.`,
    };
  }

  for (const c of region.candidates) {
    const dish = getDishById(c.dishId);
    if (dish && dish.categoryId !== region.upperCategory) {
      const upperName = region.upperCategory
        ? (getCategoryById(region.upperCategory)?.nameTr ?? region.upperCategory)
        : 'belirsiz';
      const dishCategoryName = getCategoryById(dish.categoryId)?.nameTr ?? dish.categoryId;
      return {
        ...region,
        state: 'UNKNOWN_WITH_CATEGORY',
        candidates: [],
        reasonCode: 'CATEGORY_DISH_MISMATCH',
        reasonTr: `Model üst kategoriyi ${upperName}, yemeği ${dish.nameTr} (${dishCategoryName}) olarak verdi; çelişkili çıktı nedeniyle tahmin yürütülmedi.`,
      };
    }
  }
  return region;
}

/** Bölge için alerjen çözümlemesi. UNKNOWN* durumlarında allergens daima [] döner. */
export function resolveRegionAllergens(region: EvaluatedRegion): RegionAllergenResolution {
  const unknown = (): RegionAllergenResolution => ({
    state: region.state === 'UNKNOWN' ? 'UNKNOWN' : 'UNKNOWN_WITH_CATEGORY',
    upperCategory: region.upperCategory,
    allergens: [],
    requiresStaffConsultation: true,
  });

  if (region.state === 'CONFIDENT') {
    const c = region.candidates[0];
    const dish = c ? resolveDishAllergens(c.dishId, c.confidence) : null;
    if (!dish) return unknown();
    return {
      state: 'CONFIDENT',
      dish,
      allergens: dish.allergens,
      requiresStaffConsultation: false,
    };
  }

  if (region.state === 'AMBIGUOUS') {
    const c1 = region.candidates[0];
    const c2 = region.candidates[1];
    const a = c1 ? resolveDishAllergens(c1.dishId, c1.confidence) : null;
    const b = c2 ? resolveDishAllergens(c2.dishId, c2.confidence) : null;
    if (!a || !b) return unknown();
    const combined = mergeAllergenWarnings([a.allergens, b.allergens]);
    return {
      state: 'AMBIGUOUS',
      candidates: [a, b],
      combinedAllergens: combined,
      allergens: combined,
      requiresStaffConsultation: true,
    };
  }

  return unknown();
}

/** Tepsi geneli özet: yalnızca CONFIDENT ve AMBIGUOUS bölgeler katkı verir. */
export function buildTrayAllergenSummary(
  resolutions: RegionAllergenResolution[],
): ResolvedAllergenWarning[] {
  const lists = resolutions
    .filter((r) => r.state === 'CONFIDENT' || r.state === 'AMBIGUOUS')
    .map((r) => r.allergens);
  return mergeAllergenWarnings(lists);
}
