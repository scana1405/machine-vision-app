/// <reference types="node" />
import * as fs from 'fs';
import * as path from 'path';
import {
  allergenGroups,
  categories,
  dishes,
  getAllergenById,
  getAllergensForIngredient,
  getCategoryById,
  getDishById,
  getDishesByCategory,
  getIngredientById,
  getMappingsForIngredient,
  ingredientAllergens,
  ingredients,
  knownDishIds,
} from '../src/data';
import categoriesRaw from '../src/data/categories.json';
import allergenGroupsRaw from '../src/data/allergenGroups.json';
import dishesRaw from '../src/data/dishes.json';
import ingredientsRaw from '../src/data/ingredients.json';
import ingredientAllergensRaw from '../src/data/ingredientAllergens.json';
import * as brand from '../src/theme/brand';
import { resolveDishAllergens } from '../src/services/allergen/AllergenResolverService';
import { UPPER_CATEGORY_IDS } from '../src/types/taxonomy';

const CANONICAL_CATEGORIES = ['corba', 'ana_yemek', 'yardimci_yemek', 'tatli', 'yan_urun'];
const CANONICAL_ALLERGENS = [
  'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soybeans', 'milk',
  'tree_nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs',
];
const CANONICAL_DISHES = [
  'mercimek_corbasi', 'ezogelin_corbasi', 'yayla_corbasi',
  'etli_nohut', 'kuru_fasulye', 'tavuk_sote',
  'pirinc_pilavi', 'sehriyeli_pilav', 'bulgur_pilavi',
  'sutlac', 'kazandibi', 'baklava',
];
const EMOJI = /\p{Extended_Pictographic}/u;

const allergenIds = new Set(allergenGroups.map((a) => a.id as string));
const ingredientIds = new Set(ingredients.map((i) => i.id));
const mappedIngredientIds = new Set(ingredientAllergens.map((m) => m.ingredientId));

function lucideExportNames(): Set<string> {
  const file = path.join(__dirname, '..', 'node_modules', 'lucide-react-native', 'dist', 'cjs', 'lucide-react-native.js');
  const src = fs.readFileSync(file, 'utf8');
  const names = new Set<string>();
  for (const m of src.matchAll(/^exports\.([A-Za-z0-9_]+)\s*=/gm)) {
    if (m[1]) names.add(m[1]);
  }
  return names;
}

describe('categories.json', () => {
  it('tam 5 kanonik üst kategori içerir', () => {
    expect(categories).toHaveLength(5);
    expect(categories.map((c) => c.id).sort()).toEqual([...CANONICAL_CATEGORIES].sort());
    expect([...UPPER_CATEGORY_IDS].sort()).toEqual([...CANONICAL_CATEGORIES].sort());
  });

  it('sortOrder benzersizdir ve Türkçe alanlar boş değildir', () => {
    expect(new Set(categories.map((c) => c.sortOrder)).size).toBe(5);
    for (const c of categories) {
      expect(c.nameTr.length).toBeGreaterThan(0);
      expect(c.eyebrowTr.length).toBeGreaterThan(0);
      expect(c.descriptionTr.length).toBeGreaterThan(0);
    }
  });
});

describe('allergenGroups.json', () => {
  it('tam 14 grup ve kontrat id kümesiyle birebir eşleşir', () => {
    expect(allergenGroups).toHaveLength(14);
    expect(allergenGroups.map((a) => a.id).sort()).toEqual([...CANONICAL_ALLERGENS].sort());
  });

  it('tgkCode 1..14 benzersizdir', () => {
    expect(allergenGroups.map((a) => a.tgkCode).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 14 }, (_, i) => i + 1),
    );
  });

  it('her iconName lucide-react-native içinde export edilen bir ad', () => {
    const names = lucideExportNames();
    expect(names.size).toBeGreaterThan(100);
    for (const a of allergenGroups) {
      expect({ id: a.id, icon: a.iconName, exists: names.has(a.iconName) }).toEqual({
        id: a.id,
        icon: a.iconName,
        exists: true,
      });
    }
  });

  it('metin alanları dolu', () => {
    for (const a of allergenGroups) {
      expect(a.nameTr.trim()).not.toBe('');
      expect(a.shortNameTr.trim()).not.toBe('');
      expect(a.descriptionTr.trim()).not.toBe('');
    }
  });
});

describe('emoji yasağı (veri)', () => {
  it.each([
    ['categories', categoriesRaw],
    ['allergenGroups', allergenGroupsRaw],
    ['ingredients', ingredientsRaw],
    ['ingredientAllergens', ingredientAllergensRaw],
    ['dishes', dishesRaw],
  ])('%s.json emoji içermez', (_name, data) => {
    expect(EMOJI.test(JSON.stringify(data))).toBe(false);
  });
});

describe('dishes.json taksonomi', () => {
  it('12 kanonik id içerir', () => {
    expect(dishes.map((d) => d.id).sort()).toEqual([...CANONICAL_DISHES].sort());
    expect(new Set(dishes.map((d) => d.id)).size).toBe(dishes.length);
  });

  it("'diger' bir yemek kaydı değildir", () => {
    expect(knownDishIds.has('diger')).toBe(false);
    expect(getDishById('diger')).toBeUndefined();
  });

  it('en az 3 üst kategoride en az 3 alt sınıf; toplam >= 9', () => {
    const counts = new Map<string, number>();
    for (const d of dishes) counts.set(d.categoryId, (counts.get(d.categoryId) ?? 0) + 1);
    const rich = [...counts.values()].filter((n) => n >= 3);
    expect(rich.length).toBeGreaterThanOrEqual(3);
    expect(dishes.length).toBeGreaterThanOrEqual(9);
  });

  it('en az 1 görsel benzer çift tanımlıdır; 3 çift çift yönlüdür', () => {
    const pairs = new Set<string>();
    for (const d of dishes) {
      for (const other of d.visuallySimilarDishIds) {
        const back = getDishById(other);
        expect(back).toBeDefined();
        expect(back?.visuallySimilarDishIds).toContain(d.id);
        pairs.add([d.id, other].sort().join('|'));
      }
    }
    expect(pairs.size).toBe(3);
    expect(pairs).toEqual(
      new Set(['ezogelin_corbasi|mercimek_corbasi', 'etli_nohut|kuru_fasulye', 'pirinc_pilavi|sehriyeli_pilav']),
    );
  });
});

describe('dishes.json kaynaklar', () => {
  it.each(dishes.map((d) => [d.id, d] as const))('%s: en az 2 farklı, geçerli kaynak', (_id, dish) => {
    expect(dish.sources.length).toBeGreaterThanOrEqual(2);
    const names = new Set(dish.sources.map((s) => s.sourceName));
    const hosts = new Set(dish.sources.map((s) => new URL(s.url).host));
    // Aynı siteden ikinci bir tarif eklenebilir; ancak en az 2 FARKLI kaynak adı/host şarttır.
    expect(names.size).toBeGreaterThanOrEqual(2);
    expect(hosts.size).toBeGreaterThanOrEqual(2);
    expect(new Set(dish.sources.map((s) => s.url)).size).toBe(dish.sources.length);
    for (const s of dish.sources) {
      expect(s.sourceName.trim()).not.toBe('');
      expect(s.url).toMatch(/^https?:\/\/\S+$/);
      expect(s.accessedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const parsed = new Date(`${s.accessedAt}T00:00:00Z`);
      expect(Number.isNaN(parsed.getTime())).toBe(false);
      expect(parsed.toISOString().slice(0, 10)).toBe(s.accessedAt);
    }
  });
});

describe('kaynaklar arası alerjen farkı', () => {
  const variantDishes = dishes.filter((d) =>
    d.ingredients.some((e) => e.isOptionalOrSourceVariant && mappedIngredientIds.has(e.ingredientId)),
  );

  it('en az 3 yemekte alerjen tetikleyen değişken malzeme vardır', () => {
    expect(variantDishes.length).toBeGreaterThanOrEqual(3);
  });

  it('bu yemeklerde sourceDiscrepancySummaryTr doludur', () => {
    for (const d of variantDishes) {
      expect((d.sourceDiscrepancySummaryTr ?? '').trim()).not.toBe('');
    }
  });

  it('değişken malzemelerin variantNoteTr açıklaması vardır', () => {
    for (const d of dishes) {
      for (const e of d.ingredients.filter((x) => x.isOptionalOrSourceVariant)) {
        expect((e.variantNoteTr ?? '').trim()).not.toBe('');
      }
    }
  });
});

describe('yabancı anahtar (FK) bütünlüğü', () => {
  it('dishes.categoryId geçerli', () => {
    for (const d of dishes) expect(getCategoryById(d.categoryId)).toBeDefined();
  });

  it('dishes.ingredients.ingredientId geçerli; yemekte tekrar yok', () => {
    for (const d of dishes) {
      const ids = d.ingredients.map((e) => e.ingredientId);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect({ dish: d.id, id, ok: ingredientIds.has(id) }).toEqual({ dish: d.id, id, ok: true });
    }
  });

  it('ingredientAllergens FK geçerli', () => {
    for (const m of ingredientAllergens) {
      expect({ id: m.ingredientId, ok: ingredientIds.has(m.ingredientId) }).toEqual({ id: m.ingredientId, ok: true });
      expect({ id: m.allergenId, ok: allergenIds.has(m.allergenId) }).toEqual({ id: m.allergenId, ok: true });
      expect(m.basisNoteTr.trim()).not.toBe('');
    }
  });

  it('visuallySimilarDishIds geçerli ve kendine işaret etmez', () => {
    for (const d of dishes) {
      for (const id of d.visuallySimilarDishIds) {
        expect(knownDishIds.has(id)).toBe(true);
        expect(id).not.toBe(d.id);
      }
    }
  });

  it('(ingredientId, allergenId) çifti tekrar etmez', () => {
    const keys = ingredientAllergens.map((m) => `${m.ingredientId}::${m.allergenId}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('ingredient id ve dish id benzersiz', () => {
    expect(ingredientIds.size).toBe(ingredients.length);
  });
});

describe('alerjen alanı yalnızca eşleştirme tablosunda', () => {
  const hasAllergenKey = (value: unknown): boolean => {
    if (Array.isArray(value)) return value.some(hasAllergenKey);
    if (value && typeof value === 'object') {
      return Object.entries(value).some(([k, v]) => /allergen/i.test(k) || hasAllergenKey(v));
    }
    return false;
  };

  it('dishes.json alerjen anahtarı içermez', () => {
    expect(hasAllergenKey(dishesRaw)).toBe(false);
  });

  it('ingredients.json alerjen anahtarı içermez', () => {
    expect(hasAllergenKey(ingredientsRaw)).toBe(false);
  });
});

describe('data index yardımcıları', () => {
  it('getDishById / getCategoryById / getAllergenById / getIngredientById', () => {
    expect(getDishById('sutlac')?.nameTr).toBe('Sütlaç');
    expect(getDishById('yok')).toBeUndefined();
    expect(getCategoryById('corba')?.id).toBe('corba');
    expect(getCategoryById('yok')).toBeUndefined();
    expect(getAllergenById('gluten')?.tgkCode).toBe(1);
    expect(getAllergenById('yok')).toBeUndefined();
    expect(getIngredientById('bugday_unu')?.id).toBe('bugday_unu');
    expect(getIngredientById('yok')).toBeUndefined();
  });

  it('getDishesByCategory kategoriye göre döner', () => {
    expect(getDishesByCategory('corba').map((d) => d.id).sort()).toEqual(
      ['ezogelin_corbasi', 'mercimek_corbasi', 'yayla_corbasi'],
    );
    for (const id of CANONICAL_CATEGORIES) {
      for (const d of getDishesByCategory(id as never)) expect(d.categoryId).toBe(id);
    }
    expect(getDishesByCategory('yan_urun')).toEqual([]);
  });

  it('getMappingsForIngredient / getAllergensForIngredient', () => {
    expect(getMappingsForIngredient('bugday_unu').map((m) => m.allergenId)).toContain('gluten');
    expect(getAllergensForIngredient('bugday_unu').map((a) => a.id)).toContain('gluten');
    expect(getMappingsForIngredient('tuz')).toEqual([]);
    expect(getAllergensForIngredient('olmayan')).toEqual([]);
  });

  it('knownDishIds 12 yemek içerir', () => {
    expect(knownDishIds.size).toBe(12);
  });
});

describe('pilav gluten ayrımı', () => {
  const glutenEntries = (dishId: string) =>
    (getDishById(dishId)?.ingredients ?? []).filter((e) =>
      getAllergensForIngredient(e.ingredientId).some((a) => a.id === 'gluten'),
    );

  it('pirinc_pilavi: gluten yalnızca değişken malzemeden (arpa şehriye), tüm kaynakları kapsamaz', () => {
    const entries = glutenEntries('pirinc_pilavi');
    expect(entries.map((e) => e.ingredientId)).toEqual(['arpa_sehriye']);
    const e = entries[0]!;
    expect(e.isOptionalOrSourceVariant).toBe(true);
    const sourceCount = getDishById('pirinc_pilavi')!.sources.length;
    expect((e.foundInSourceIndices ?? []).length).toBeLessThan(sourceCount);
  });

  it('sehriyeli_pilav: gluten standart malzemeden (arpa şehriye)', () => {
    const entries = glutenEntries('sehriyeli_pilav');
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.some((e) => !e.isOptionalOrSourceVariant)).toBe(true);
  });
});

describe('foundInSourceIndices (değişken malzeme kaynak indeksleri)', () => {
  it('her değişken malzemede var, boş değil, benzersiz ve geçerli indeks', () => {
    let checked = 0;
    for (const d of dishes) {
      for (const e of d.ingredients.filter((x) => x.isOptionalOrSourceVariant)) {
        const idx = e.foundInSourceIndices;
        const label = `${d.id}/${e.ingredientId}`;
        expect({ label, defined: Array.isArray(idx) }).toEqual({ label, defined: true });
        expect({ label, nonEmpty: (idx ?? []).length > 0 }).toEqual({ label, nonEmpty: true });
        expect({ label, unique: new Set(idx).size === (idx ?? []).length }).toEqual({ label, unique: true });
        for (const i of idx ?? []) {
          expect({ label, i, valid: Number.isInteger(i) && i >= 0 && i < d.sources.length }).toEqual({
            label,
            i,
            valid: true,
          });
        }
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('standart malzemede foundInSourceIndices yoktur', () => {
    for (const d of dishes) {
      for (const e of d.ingredients.filter((x) => !x.isOptionalOrSourceVariant)) {
        expect({ id: `${d.id}/${e.ingredientId}`, has: 'foundInSourceIndices' in e }).toEqual({
          id: `${d.id}/${e.ingredientId}`,
          has: false,
        });
      }
    }
  });

  it('mercimek_corbasi: bulyon ve et suyu kaynaklı Kereviz uyarısı üretilir (standard, tüm kaynaklar kapsanır)', () => {
    const celery = resolveDishAllergens('mercimek_corbasi', 1)!.allergens.find((w) => w.allergen.id === 'celery');
    expect(celery).toBeDefined();
    expect(celery?.certaintyType).toBe('standard');
    expect(celery?.triggerIngredientsTr.join(' ').toLowerCase()).toContain('bulyon');
  });
});

describe('et suyu / tavuk suyu -> kereviz eşlemesi', () => {
  it.each(['et_suyu', 'tavuk_suyu'])('%s kereviz (celery) ile eşlenir', (id) => {
    expect(ingredientAllergens.some((m) => m.ingredientId === id && m.allergenId === 'celery')).toBe(true);
    expect(getAllergensForIngredient(id).map((a) => a.id)).toContain('celery');
  });

  it('ezogelin: et_suyu değişken malzeme, yalnızca MEB kaynağı [2]', () => {
    const e = getDishById('ezogelin_corbasi')!.ingredients.find((x) => x.ingredientId === 'et_suyu');
    expect(e?.isOptionalOrSourceVariant).toBe(true);
    expect(e?.foundInSourceIndices).toEqual([2]);
  });
});

describe('brand.resultsDisclaimerTr', () => {
  it('"doğrulanmış" içermez, "görüntüden doğrudan tespit edilmemiştir" içerir', () => {
    expect(brand.resultsDisclaimerTr.toLocaleLowerCase('tr-TR')).not.toContain('doğrulanmış');
    expect(brand.resultsDisclaimerTr).toContain('görüntüden doğrudan tespit edilmemiştir');
  });
});

describe('yasak ifade: "içermez" veri dosyalarında geçmez', () => {
  it.each([
    ['categories', categoriesRaw],
    ['allergenGroups', allergenGroupsRaw],
    ['ingredients', ingredientsRaw],
    ['ingredientAllergens', ingredientAllergensRaw],
    ['dishes', dishesRaw],
  ])('%s.json', (_name, data) => {
    expect(JSON.stringify(data).toLocaleLowerCase('tr-TR')).not.toMatch(/içermez|icermez|alerjensiz/);
  });
});
