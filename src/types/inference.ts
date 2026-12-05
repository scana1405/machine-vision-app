import type { ThresholdConfig } from './decision';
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

/** Üst kategori tahmini. */
export interface CategoryPrediction {
  categoryId: UpperCategoryId;
  /** [0.0, 1.0] arası olasılık / güven skoru. */
  confidence: number;
}

/** Alt sınıf (yemek) tahmini. */
export interface DishPrediction {
  /** dishes.json içindeki kanonik ID veya 'diger'. */
  dishId: string;
  /** [0.0, 1.0] arası olasılık / güven skoru. */
  confidence: number;
}

/** Modelin tespit ettiği ham bölge. Alerjen alanı İÇERMEZ. */
export interface RawDetectedRegion {
  /** Tepsi içindeki benzersiz bölge kimliği (örn. "reg_1"). */
  regionId: string;
  bbox: NormalizedBoundingBox;
  /** Nesne/bölge tespit güven skoru [0.0, 1.0]. */
  detectionConfidence: number;
  /** Üst kategori tahminleri (azalan sırada, en az top-2). */
  categoryPredictions: CategoryPrediction[];
  /** Yemek tahminleri (azalan sırada, en az top-3). */
  dishPredictions: DishPrediction[];
}

/** Mock, REST ve On-Device adapter'larının döndürdüğü ortak ham yanıt. */
export interface RawTrayInferenceResponse {
  /** Sözleşme versiyonu — uyumsuzluk kontrolü için. */
  schemaVersion: '1.0.0';
  /** Model tanımlayıcısı (örn. "mock-v1"). */
  modelName: string;
  modelVersion: string;
  /** Çıkarım süresi (milisaniye). */
  inferenceTimeMs: number;
  /** Analiz edilen görselin piksel boyutları. */
  imageDimensions: {
    width: number;
    height: number;
  };
  /** Tepside ayrıştırılan yemek bölgeleri. */
  regions: RawDetectedRegion[];
}

/** Çıkarım isteği. */
export interface InferenceRequest {
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  /** İptal için AbortController sinyali. */
  signal?: AbortSignal;
}

/** Çıkarım motoru kimliği. */
export type EngineId = 'mock' | 'rest_api' | 'on_device';

/** Bağlantı / sağlık kontrolü sonucu. */
export interface HealthCheckResult {
  ok: boolean;
  /** Kullanıcıya gösterilecek Türkçe ayrıntı. */
  detailTr: string;
  /** Bağlı model bilgisi (örn. "izu-tray-yolo11-hier 1.0.0"). */
  modelInfo?: string;
}

/** Tüm çıkarım motorlarının uyduğu arayüz (Strategy). */
export interface InferenceEngine {
  readonly id: EngineId;
  readonly displayNameTr: string;
  analyzeTray(request: InferenceRequest): Promise<RawTrayInferenceResponse>;
  checkHealth(): Promise<HealthCheckResult>;
  /** GET /v1/model-info (§5.2). Yalnızca destekleyen motorlarda (REST API) bulunur. */
  getModelInfo?(): Promise<ModelInfoResponse>;
}

/** GET /v1/health yanıtı (§5.1). */
export interface HealthResponse {
  status: string;
  modelLoaded: boolean;
  modelName: string;
  modelVersion: string;
  schemaVersion: string;
}

/** GET /v1/model-info yanıtı (§5.2). */
export interface ModelInfoResponse {
  modelName: string;
  modelVersion: string;
  supportedCategories: UpperCategoryId[];
  supportedDishIds: string[];
  recommendedThresholds: ThresholdConfig;
}

/** REST API hata kodları (§5.3). */
export type ApiErrorCode =
  | 'IMAGE_TOO_BLURRY'
  | 'INVALID_IMAGE'
  | 'MODEL_NOT_READY'
  | 'INTERNAL_ERROR';

/** REST API hata yanıtı gövdesi (§5.3). */
export interface ApiErrorResponse {
  error: {
    code: ApiErrorCode;
    /** İnsan tarafından okunabilir Türkçe açıklama. */
    message: string;
  };
}

/** Mock adapter'ın 4 akademik demo senaryosu. */
export type MockScenarioId =
  | 'standard_tray'
  | 'ambiguous_tray'
  | 'unknown_tray'
  | 'source_discrepancy_tray';
