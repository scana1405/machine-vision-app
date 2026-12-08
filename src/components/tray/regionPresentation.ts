import { UPPER_CATEGORY_LABELS_TR } from '../../types/taxonomy';
import type { AnalyzedRegion } from '../../types/analysis';
import { formatConfidencePct } from '../common/ConfidenceMetric';

/** Bölgenin kullanıcıya görünen yemek adı (kart ve a11y için). */
export function getRegionTitle(region: AnalyzedRegion): string {
  const res = region.resolution;
  if (res.state === 'CONFIDENT') return res.dish.dishNameTr;
  if (res.state === 'AMBIGUOUS') return '2 Aday';
  return 'Belirsiz';
}

function categoryName(region: AnalyzedRegion): string | undefined {
  return region.upperCategory ? UPPER_CATEGORY_LABELS_TR[region.upperCategory]?.nameTr : undefined;
}

function pct(v: number): string {
  return formatConfidencePct(v);
}

/** Tepsi kanvasındaki kompakt kutu etiketi. */
export function getCanvasLabel(region: AnalyzedRegion): string {
  const i = region.displayIndex;
  const cat = categoryName(region);
  switch (region.state) {
    case 'CONFIDENT': {
      const c = region.candidates[0]?.confidence ?? 0;
      return `${i} · ${cat ?? 'Yemek'} · %${pct(c)}`;
    }
    case 'AMBIGUOUS':
      return `${i} · 2 Olası Yemek`;
    case 'UNKNOWN_WITH_CATEGORY':
      return `${i} · ${cat ?? 'Kategori'}?`;
    default:
      return `${i} · Belirsiz`;
  }
}

/** Ekran okuyucu etiketi. */
export function getRegionA11yLabel(region: AnalyzedRegion): string {
  const i = region.displayIndex;
  const cat = categoryName(region);
  const res = region.resolution;
  if (res.state === 'CONFIDENT') {
    const c = region.candidates[0]?.confidence ?? 0;
    return `Bölge ${i}, ${cat ?? 'yemek'}, ${res.dish.dishNameTr}, yüzde ${pct(c)} güven`;
  }
  if (res.state === 'AMBIGUOUS') {
    const [a, b] = res.candidates;
    return `Bölge ${i}, ${cat ?? 'yemek'}, iki olası yemek: ${a.dishNameTr} yüzde ${pct(a.confidence)}, ${b.dishNameTr} yüzde ${pct(b.confidence)}. Kesin sonuç değildir`;
  }
  return `Bölge ${i}, ${cat ?? 'kategori belirsiz'}, yemek tanınamadı`;
}

export function isUnknownRegion(region: AnalyzedRegion): boolean {
  return region.state === 'UNKNOWN' || region.state === 'UNKNOWN_WITH_CATEGORY';
}

/** Kart üzerindeki alerjen sayısı. null: alerjen üretilmedi. */
export function getAllergenCount(region: AnalyzedRegion): number | null {
  const res = region.resolution;
  if (res.state === 'CONFIDENT') return res.allergens.length;
  if (res.state === 'AMBIGUOUS') return res.combinedAllergens.length;
  return null;
}
