/**
 * Uçtan uca analiz hattı. Expo bağımlılıkları DI ile (PipelineDeps) verilir; Jest'te test edilebilir.
 */
import type { AnalysisProgress, AnalysisStepId, AnalyzedRegion, TrayAnalysisResult } from '../../types/analysis';
import type { RegionAllergenResolution } from '../../types/database';
import type { EvaluatedRegion, ThresholdConfig } from '../../types/decision';
import type { InferenceEngine, MockScenarioId, NormalizedBoundingBox } from '../../types/inference';
import { evaluateTray } from '../decision/DecisionPolicyEngine';
import { InferenceError } from '../inference/errors';
import {
  buildTrayAllergenSummary,
  reconcileWithDatabase,
  resolveRegionAllergens,
} from '../allergen/AllergenResolverService';

/** Fotoğrafsız mock demo için sanal görsel (UI bunu SVG tepsi çizimiyle gösterir). */
export const DEMO_TRAY_IMAGE_URI = 'tepsi-demo://tray';
export const DEMO_TRAY_DIMENSIONS = { width: 1280, height: 960 } as const;

export interface PipelineDeps {
  preprocessImage(uri: string): Promise<{ uri: string; width: number; height: number }>;
  cropThumbnail(uri: string, width: number, height: number, bbox: NormalizedBoundingBox): Promise<string>;
}

export const ANALYSIS_STEPS: readonly { step: AnalysisStepId; labelTr: string }[] = [
  { step: 'preprocess', labelTr: 'Görüntü hazırlanıyor...' },
  { step: 'segment', labelTr: 'Tepsideki yemek bölgeleri ayrıştırılıyor...' },
  { step: 'classify', labelTr: 'Üst kategori ve yemek sınıfları belirleniyor...' },
  { step: 'resolve', labelTr: 'Reçete veritabanı ve TGK alerjenleri eşleştiriliyor...' },
  { step: 'crop', labelTr: 'Yemek önizlemeleri hazırlanıyor...' },
];

export interface RunTrayAnalysisParams {
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  engine: InferenceEngine;
  thresholds: ThresholdConfig;
  scenarioId?: MockScenarioId;
  signal?: AbortSignal;
  onProgress?: (p: AnalysisProgress) => void;
  deps: PipelineDeps;
}

const ROW_TOLERANCE = 0.15;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new InferenceError('ABORTED', 'Analiz iptal edildi.');
}

/** Bölgeleri önce satır (y, 0.15 toleranslı), sonra x sırasına dizip 1..n numara verir. */
function orderRegions<T extends { bbox: NormalizedBoundingBox }>(regions: T[]): T[] {
  const withCenter = regions.map((r) => ({
    r,
    cx: r.bbox.x + r.bbox.width / 2,
    cy: r.bbox.y + r.bbox.height / 2,
  }));
  withCenter.sort((a, b) => a.cy - b.cy);
  const rows: (typeof withCenter)[] = [];
  let anchor = -Infinity;
  for (const item of withCenter) {
    const current = rows[rows.length - 1];
    if (current && item.cy - anchor <= ROW_TOLERANCE) {
      current.push(item);
    } else {
      rows.push([item]);
      anchor = item.cy;
    }
  }
  return rows.flatMap((row) => row.sort((a, b) => a.cx - b.cx)).map((i) => i.r);
}

/**
 * Çalışma zamanı tutarlılık denetimi: AnalyzedRegion.state === resolution.state olmalı ve
 * UNKNOWN* çözümlerinde alerjen bulunmamalıdır. Uyumsuzlukta bölge UNKNOWN* çözümüne düşürülür;
 * asla alerjen üretilmez.
 */
function resolveConsistently(region: EvaluatedRegion): AnalyzedRegionCore {
  const resolution = resolveRegionAllergens(region);
  const unknownLeak =
    (resolution.state === 'UNKNOWN' || resolution.state === 'UNKNOWN_WITH_CATEGORY') &&
    resolution.allergens.length > 0;
  if (resolution.state === region.state && !unknownLeak) return { region, resolution };

  const downgraded: EvaluatedRegion = {
    ...region,
    state: region.upperCategory ? 'UNKNOWN_WITH_CATEGORY' : 'UNKNOWN',
    candidates: [],
    reasonCode: 'CONSISTENCY_GUARD',
    reasonTr:
      'Reçete çözümlemesi bölge kararıyla tutarsız çıktı; güvenlik gereği tahmin yürütülmedi ve alerjen üretilmedi.',
  };
  return {
    region: downgraded,
    resolution: {
      state: downgraded.state as 'UNKNOWN' | 'UNKNOWN_WITH_CATEGORY',
      upperCategory: downgraded.upperCategory,
      allergens: [],
      requiresStaffConsultation: true,
    },
  };
}

interface AnalyzedRegionCore {
  region: EvaluatedRegion;
  resolution: RegionAllergenResolution;
}

function makeId(): string {
  return `scan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function runTrayAnalysis(params: RunTrayAnalysisParams): Promise<TrayAnalysisResult> {
  const { engine, thresholds, signal, onProgress, deps } = params;
  const total = ANALYSIS_STEPS.length;
  const report = (step: AnalysisStepId): void => {
    const idx = ANALYSIS_STEPS.findIndex((s) => s.step === step);
    const meta = ANALYSIS_STEPS[idx];
    if (!meta || !onProgress) return;
    onProgress({ step, labelTr: meta.labelTr, index: idx, total });
  };

  throwIfAborted(signal);
  report('preprocess');
  let image = { uri: params.imageUri, width: params.imageWidth, height: params.imageHeight };
  const isDemo = params.imageUri === DEMO_TRAY_IMAGE_URI;
  if (!isDemo) {
    image = await deps.preprocessImage(params.imageUri);
  }
  throwIfAborted(signal);

  report('segment');
  const raw = await engine.analyzeTray({
    imageUri: image.uri,
    imageWidth: image.width,
    imageHeight: image.height,
    ...(signal ? { signal } : {}),
  });
  throwIfAborted(signal);

  report('classify');
  const evaluation = evaluateTray(raw, thresholds);
  const reconciled: EvaluatedRegion[] = evaluation.regions.map(reconcileWithDatabase);
  throwIfAborted(signal);

  report('resolve');
  const ordered = orderRegions(reconciled);
  const regions: AnalyzedRegion[] = ordered.map((r, i) => {
    const { region, resolution } = resolveConsistently(r);
    return { ...region, displayIndex: i + 1, resolution };
  });
  const trayAllergenSummary = buildTrayAllergenSummary(regions.map((r) => r.resolution));
  throwIfAborted(signal);

  report('crop');
  if (!isDemo) {
    const settled = await Promise.allSettled(
      regions.map((r) => deps.cropThumbnail(image.uri, image.width, image.height, r.bbox)),
    );
    settled.forEach((s, i) => {
      const region = regions[i];
      if (region && s.status === 'fulfilled') region.thumbnailUri = s.value;
    });
    throwIfAborted(signal);
  }

  const result: TrayAnalysisResult = {
    id: makeId(),
    createdAt: new Date().toISOString(),
    imageUri: image.uri,
    imageWidth: image.width,
    imageHeight: image.height,
    engineId: engine.id,
    modelName: raw.modelName,
    modelVersion: raw.modelVersion,
    inferenceTimeMs: raw.inferenceTimeMs,
    thresholds: { ...thresholds },
    regions,
    discardedRegionCount: evaluation.discardedRegionIds.length,
    trayAllergenSummary,
  };
  if (params.scenarioId) result.scenarioId = params.scenarioId;
  return result;
}
