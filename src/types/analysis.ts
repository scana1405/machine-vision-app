import type { EvaluatedRegion, ThresholdConfig } from './decision';
import type { RegionAllergenResolution, ResolvedAllergenWarning } from './database';
import type { EngineId, MockScenarioId } from './inference';

/** Analiz hattı adım kimliği. */
export type AnalysisStepId = 'preprocess' | 'segment' | 'classify' | 'resolve' | 'crop';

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

/** Karar + alerjen çözümlemesi + küçük görsel birleşimi. */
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
  engineId: EngineId;
  modelName: string;
  modelVersion: string;
  inferenceTimeMs: number;
  /** Analizde kullanılan eşikler. */
  thresholds: ThresholdConfig;
  /** Mock modda hangi demo senaryosunun kullanıldığı. */
  scenarioId?: MockScenarioId;
  regions: AnalyzedRegion[];
  /** Gürültü olarak elenen bölge sayısı. */
  discardedRegionCount: number;
  /** Tepsi geneli birleşik olası alerjen özeti. */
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
