import type { EvaluatedRegion, ThresholdConfig } from './decision';
import type { RegionAllergenResolution, ResolvedAllergenWarning } from './database';

/** Analiz hattı adım kimliği. */
export type AnalysisStepId = 'preprocess' | 'analyze' | 'crop';

/** Analiz ilerleme bildirimi (UI ilerleme listesi için). */
export interface AnalysisProgress {
  step: AnalysisStepId;
  /** Türkçe adım etiketi. */
  labelTr: string;
  /** Adım sırası (0 tabanlı). */
  index: number;
  /** Toplam adım sayısı. */
  total: number;
}

/** Sunucudan dönen karar + alerjen çözümlemesi + yerelde kırpılmış küçük görsel. */
export interface AnalyzedRegion extends EvaluatedRegion {
  /** Kullanıcıya görünen 1 tabanlı sıra numarası. */
  displayIndex: number;
  resolution: RegionAllergenResolution;
  /** Kırpılmış önizleme görseli URI'si. */
  thumbnailUri?: string;
}

/** Uçtan uca tepsi analiz sonucu. */
export interface TrayAnalysisResult {
  id: string;
  /** ISO zaman damgası. */
  createdAt: string;
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  modelName: string;
  modelVersion: string;
  inferenceTimeMs: number;
  /** Sunucunun analizde kullandığı eşikler (opsiyonel). */
  thresholds?: ThresholdConfig;
  regions: AnalyzedRegion[];
  /** Gürültü olarak elenen bölge sayısı. */
  discardedRegionCount: number;
  /** Tepsi geneli birleşik olası alerjen özeti (sunucudan gelir). */
  trayAllergenSummary: ResolvedAllergenWarning[];
}

/** Yerel tarama geçmişi kaydı. */
export interface ScanHistoryEntry {
  id: string;
  createdAt: string;
  dishCount: number;
  imageUri: string;
  result: TrayAnalysisResult;
}
