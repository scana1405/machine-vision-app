/**
 * İnce istemci (thin-client) analiz hattı:
 * Görüntüyü hazırlar -> Backend REST API'ye gönderir -> Bölgeleri sıralar ve kırpılmış önizleme üretir.
 * Tüm model çıkarımı, karar eşikleri ve reçete–alerjen veritabanı işlemleri sunucuda yapılır.
 */
import type { AnalysisProgress, AnalysisStepId, AnalyzedRegion, TrayAnalysisResult } from '../../types/analysis';
import type { BackendAnalyzedRegion, NormalizedBoundingBox, TrayBackendClient } from '../../types/inference';
import { InferenceError } from '../inference/errors';

export interface PipelineDeps {
  preprocessImage(uri: string): Promise<{ uri: string; width: number; height: number }>;
  cropThumbnail(uri: string, width: number, height: number, bbox: NormalizedBoundingBox): Promise<string>;
}

export const ANALYSIS_STEPS: readonly { step: AnalysisStepId; labelTr: string }[] = [
  { step: 'preprocess', labelTr: 'Görüntü hazırlanıyor...' },
  { step: 'analyze', labelTr: 'Sunucu tepsiyi ve reçeteleri analiz ediyor...' },
  { step: 'crop', labelTr: 'Yemek önizlemeleri hazırlanıyor...' },
];

export interface RunTrayAnalysisParams {
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  client: TrayBackendClient;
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
 * İstemci tarafı son güvenlik koruması: UNKNOWN* durumlarında alerjen sızıntısını engeller.
 */
function guardRegion(region: BackendAnalyzedRegion, displayIndex: number): AnalyzedRegion {
  if (region.state === 'UNKNOWN' || region.state === 'UNKNOWN_WITH_CATEGORY') {
    return {
      ...region,
      displayIndex,
      resolution: {
        state: region.state,
        upperCategory: region.upperCategory,
        allergens: [],
        requiresStaffConsultation: true,
      },
    };
  }
  return { ...region, displayIndex };
}

function makeId(): string {
  return `scan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function runTrayAnalysis(params: RunTrayAnalysisParams): Promise<TrayAnalysisResult> {
  const { client, signal, onProgress, deps } = params;
  const total = ANALYSIS_STEPS.length;
  const report = (step: AnalysisStepId): void => {
    const idx = ANALYSIS_STEPS.findIndex((s) => s.step === step);
    const meta = ANALYSIS_STEPS[idx];
    if (!meta || !onProgress) return;
    onProgress({ step, labelTr: meta.labelTr, index: idx, total });
  };

  throwIfAborted(signal);
  report('preprocess');
  const image = await deps.preprocessImage(params.imageUri);
  throwIfAborted(signal);

  report('analyze');
  const response = await client.analyzeTray({
    imageUri: image.uri,
    imageWidth: image.width,
    imageHeight: image.height,
    ...(signal ? { signal } : {}),
  });
  throwIfAborted(signal);

  const ordered = orderRegions(response.regions);
  const regions: AnalyzedRegion[] = ordered.map((r, i) => guardRegion(r, i + 1));

  report('crop');
  const settled = await Promise.allSettled(
    regions.map((r) => deps.cropThumbnail(image.uri, image.width, image.height, r.bbox)),
  );
  settled.forEach((s, i) => {
    const region = regions[i];
    if (region && s.status === 'fulfilled') region.thumbnailUri = s.value;
  });
  throwIfAborted(signal);

  const result: TrayAnalysisResult = {
    id: makeId(),
    createdAt: new Date().toISOString(),
    imageUri: image.uri,
    imageWidth: image.width,
    imageHeight: image.height,
    modelName: response.modelName,
    modelVersion: response.modelVersion,
    inferenceTimeMs: response.inferenceTimeMs,
    ...(response.thresholds ? { thresholds: response.thresholds } : {}),
    regions,
    discardedRegionCount: response.discardedRegionCount,
    trayAllergenSummary: response.trayAllergenSummary,
  };
  return result;
}
