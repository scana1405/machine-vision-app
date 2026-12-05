import { allergenGroups, dishes, getIngredientById, ingredientAllergens } from '../../data';
import { resolveDishAllergens } from '../../services/allergen/AllergenResolverService';
import type { AllergenId, DishRecord, ResolvedDishAllergenReport } from '../../types/database';

export interface CatalogDishEntry {
  dish: DishRecord;
  report: ResolvedDishAllergenReport;
}

export interface TgkGroupEntry {
  allergenId: AllergenId;
  ingredientNamesTr: string[];
  basisNotesTr: string[];
  dishCount: number;
}

/** Katalog yemek listesi: alerjenler yalnızca çözümleyiciden alınır (güven parametresi katalogda anlamsızdır). */
export function buildDishEntries(): CatalogDishEntry[] {
  const entries: CatalogDishEntry[] = [];
  for (const dish of dishes) {
    const report = resolveDishAllergens(dish.id, 1);
    if (report) entries.push({ dish, report });
  }
  return entries;
}

/** TGK grup başına eşlenen malzemeler, gerekçe notları ve tetikleyebilen yemek sayısı. */
export function buildTgkGroupEntries(dishEntries: readonly CatalogDishEntry[]): TgkGroupEntry[] {
  return allergenGroups.map((group) => {
    const maps = ingredientAllergens.filter((m) => m.allergenId === group.id);
    const ingredientNamesTr = maps.map((m) => getIngredientById(m.ingredientId)?.nameTr ?? m.ingredientId);
    const basisNotesTr = Array.from(new Set(maps.map((m) => m.basisNoteTr)));
    const dishCount = dishEntries.filter((e) => e.report.allergens.some((a) => a.allergen.id === group.id)).length;
    return { allergenId: group.id, ingredientNamesTr, basisNotesTr, dishCount };
  });
}
