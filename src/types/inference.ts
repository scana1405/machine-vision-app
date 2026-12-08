import type { EvaluatedRegion, ThresholdConfig } from './decision';
import type { BackendCatalogResponse, RegionAllergenResolution, ResolvedAllergenWarning } from './database';
import type { UpperCategoryId } from './taxonomy';

/** Görüntü boyutundan bağımsız [0.0, 1.0] normalize sınırlayıcı kutu. */
export interface NormalizedBoundingBox {
  /** Sol üst köşe X oranı [0.0, 1.0]. */
  x: number;
  /** Sol üst köşe Y oranı [0.0, 1.0]. */
  y: number;
  /** Kutu genişlik oranı (0.0, 1.0]. */
  width: number;
  /** Kutu yükseklik oranı (0.0, 1.0]. */
  height: number;
}

/** Sunucudan gelen çözümlenmiş tek bölge. */
export interface BackendAnalyzedRegion extends EvaluatedRegion {
  resolution: RegionAllergenResolution;
}

/** POST /v1/analyze-tray sunucu yanıtı (tüm model + DB çözümlemesi sunucuda yapılır). */
export interface BackendTrayAnalysisResponse {
  /** Sözleşme versiyonu — uyumsuzluk kontrolü için. */
  schemaVersion: '2.0.0';
  /** Model tanımlayıcısı (örn. "izu-tray-yolo11-hier"). */
  modelName: string;
  modelVersion: string;
  /** Çıkarım süresi (milisaniye). */
  inferenceTimeMs: number;
  /** Analiz edilen görselin piksel boyutları. */
  imageDimensions: {
    width: number;
    height: number;
  };
  /** Gürültü filtresiyle elenen bölge sayısı. */
  discardedRegionCount: number;
  /** Sunucunun kullandığı karar eşikleri (opsiyonel). */
  thresholds?: ThresholdConfig;
  /** Tepsideki çözümlenmiş yemek bölgeleri. */
  regions: BackendAnalyzedRegion[];
  /** Tepsi geneli birleşik olası alerjen özeti. */
  trayAllergenSummary: ResolvedAllergenWarning[];
}

/** Analiz isteği. */
export interface InferenceRequest {
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  /** İptal için AbortController sinyali. */
  signal?: AbortSignal;
}

/** Bağlantı / sağlık kontrolü sonucu. */
export interface HealthCheckResult {
  ok: boolean;
  /** Kullanıcıya gösterilecek Türkçe ayrıntı. */
  detailTr: string;
  /** Bağlı model bilgisi (örn. "izu-tray-yolo11-hier v1.0.0"). */
  modelInfo?: string;
}

/** Sunucu istemci arayüzü. */
export interface TrayBackendClient {
  analyzeTray(request: InferenceRequest): Promise<BackendTrayAnalysisResponse>;
  checkHealth(): Promise<HealthCheckResult>;
  getModelInfo(): Promise<ModelInfoResponse>;
  getCatalog(signal?: AbortSignal): Promise<BackendCatalogResponse>;
}

/** GET /v1/health yanıtı. */
export interface HealthResponse {
  status: string;
  modelLoaded: boolean;
  modelName: string;
  modelVersion: string;
  schemaVersion: string;
}

/** GET /v1/model-info yanıtı. */
export interface ModelInfoResponse {
  modelName: string;
  modelVersion: string;
  supportedCategories: UpperCategoryId[];
  supportedDishIds: string[];
  recommendedThresholds?: ThresholdConfig;
}

/** REST API hata kodları. */
export type ApiErrorCode =
  | 'IMAGE_TOO_BLURRY'
  | 'INVALID_IMAGE'
  | 'MODEL_NOT_READY'
  | 'INTERNAL_ERROR';

/** REST API hata yanıtı gövdesi. */
export interface ApiErrorResponse {
  error: {
    code: ApiErrorCode;
    /** İnsan tarafından okunabilir Türkçe açıklama. */
    message: string;
  };
}
