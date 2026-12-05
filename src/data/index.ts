/**
 * İlişkisel Reçete & TGK Alerjen Veritabanı — tipli yükleyici.
 * Saf veri katmanı: react-native / expo importu bulunmaz.
 */
import type { CategoryMeta, UpperCategoryId } from '../types/taxonomy';
import type {
  AllergenGroup,
  AllergenId,
  DishRecord,
  Ingredient,
  IngredientAllergenMapping,
} from '../types/database';

import categoriesJson from './categories.json';
import allergenGroupsJson from './allergenGroups.json';
import ingredientsJson from './ingredients.json';
import ingredientAllergensJson from './ingredientAllergens.json';
import dishesJson from './dishes.json';

export const categories: readonly CategoryMeta[] = [
  ...(categoriesJson as unknown as CategoryMeta[]),
].sort((a, b) => a.sortOrder - b.sortOrder);

export const allergenGroups: readonly AllergenGroup[] = [
  ...(allergenGroupsJson as unknown as AllergenGroup[]),
].sort((a, b) => a.tgkCode - b.tgkCode);

export const ingredients: readonly Ingredient[] = ingredientsJson as Ingredient[];

export const ingredientAllergens: readonly IngredientAllergenMapping[] =
  ingredientAllergensJson as unknown as IngredientAllergenMapping[];

export const dishes: readonly DishRecord[] = dishesJson as unknown as DishRecord[];

const categoryMap = new Map<UpperCategoryId, CategoryMeta>(
  categories.map((c) => [c.id, c]),
);
const allergenMap = new Map<AllergenId, AllergenGroup>(
  allergenGroups.map((a) => [a.id, a]),
);
const ingredientMap = new Map<string, Ingredient>(ingredients.map((i) => [i.id, i]));
const dishMap = new Map<string, DishRecord>(dishes.map((d) => [d.id, d]));

const mappingsByIngredient = new Map<string, IngredientAllergenMapping[]>();
for (const m of ingredientAllergens) {
  const list = mappingsByIngredient.get(m.ingredientId);
  if (list) list.push(m);
  else mappingsByIngredient.set(m.ingredientId, [m]);
}

const dishesByCategory = new Map<UpperCategoryId, DishRecord[]>();
for (const d of dishes) {
  const list = dishesByCategory.get(d.categoryId);
  if (list) list.push(d);
  else dishesByCategory.set(d.categoryId, [d]);
}

/** Veritabanında kayıtlı tüm yemek kimlikleri. */
export const knownDishIds: ReadonlySet<string> = new Set(dishes.map((d) => d.id));

export function getCategoryById(id: string): CategoryMeta | undefined {
  return categoryMap.get(id as UpperCategoryId);
}

export function getDishById(id: string): DishRecord | undefined {
  return dishMap.get(id);
}

export function getAllergenById(id: string): AllergenGroup | undefined {
  return allergenMap.get(id as AllergenId);
}

export function getIngredientById(id: string): Ingredient | undefined {
  return ingredientMap.get(id);
}

export function getMappingsForIngredient(ingredientId: string): IngredientAllergenMapping[] {
  return mappingsByIngredient.get(ingredientId) ?? [];
}

export function getAllergensForIngredient(ingredientId: string): AllergenGroup[] {
  const result: AllergenGroup[] = [];
  for (const m of getMappingsForIngredient(ingredientId)) {
    const a = allergenMap.get(m.allergenId);
    if (a) result.push(a);
  }
  return result;
}

export function getDishesByCategory(categoryId: UpperCategoryId): DishRecord[] {
  return dishesByCategory.get(categoryId) ?? [];
}
