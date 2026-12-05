import type {
  HealthCheckResult,
  InferenceEngine,
  InferenceRequest,
  ModelInfoResponse,
  RawTrayInferenceResponse,
} from '../../types/inference';
import { InferenceError, isInferenceError } from './errors';
import {
  apiErrorResponseSchema,
  parseHealthResponse,
  parseModelInfoResponse,
  parseRawTrayInferenceResponse,
} from './schemas';

export interface RestApiAdapterOptions {
  baseUrl: string;
  /** analyze-tray zaman aşımı (ms). Varsayılan 15000. */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const SUPPORTED_SCHEMA_VERSION = '1.0.0';
const HEALTH_TIMEOUT_MS = 5000;

const NETWORK_MESSAGE_TR =
  'Model sunucusuna ulaşılamadı. Telefon ve sunucunun aynı ağda olduğundan ve adresin doğru olduğundan emin olun.';

interface JsonResult {
  status: number;
  ok: boolean;
  json: unknown;
}

/** RN'nin multipart dosya nesnesi (web Blob'u değildir). */
interface RnFilePart {
  uri: string;
  name: string;
  type: string;
}

export class RestApiInferenceAdapter implements InferenceEngine {
  readonly id = 'rest_api' as const;
  readonly displayNameTr = 'REST API';
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor({ baseUrl, timeoutMs = 15000, fetchImpl }: RestApiAdapterOptions) {
    this.baseUrl = baseUrl.trim().replace(/\/+$/, '');
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  async analyzeTray(request: InferenceRequest): Promise<RawTrayInferenceResponse> {
    const form = new FormData();
    const part: RnFilePart = { uri: request.imageUri, name: 'tray.jpg', type: 'image/jpeg' };
    form.append('image', part as unknown as Blob);
    form.append('include_debug', 'false');

    const result = await this.requestJson(
      `${this.baseUrl}/v1/analyze-tray`,
      { method: 'POST', body: form },
      this.timeoutMs,
      request.signal,
    );
    if (!result.ok) throw this.toHttpError(result);
    return parseRawTrayInferenceResponse(result.json);
  }

  async checkHealth(): Promise<HealthCheckResult> {
    try {
      const result = await this.requestJson(
        `${this.baseUrl}/v1/health`,
        { method: 'GET' },
        Math.min(HEALTH_TIMEOUT_MS, this.timeoutMs),
      );
      if (!result.ok) throw this.toHttpError(result);
      const health = parseHealthResponse(result.json);
      if (health.status !== 'ok') {
        return {
          ok: false,
          detailTr: `Sunucu hazır değil (durum: "${health.status}"). Sunucu günlüklerini kontrol edin.`,
        };
      }
      if (!health.modelLoaded) {
        return { ok: false, detailTr: 'Sunucu çalışıyor ancak model henüz belleğe yüklenmemiş.' };
      }
      if (health.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
        return {
          ok: false,
          detailTr: `Sunucu sözleşme sürümü (${health.schemaVersion}) uygulamayla uyumsuz; beklenen ${SUPPORTED_SCHEMA_VERSION}.`,
        };
      }
      return {
        ok: true,
        detailTr: 'Bağlantı başarılı. Model hazır.',
        modelInfo: `${health.modelName} v${health.modelVersion}`,
      };
    } catch (error) {
      const detailTr = isInferenceError(error) ? error.messageTr : NETWORK_MESSAGE_TR;
      return { ok: false, detailTr };
    }
  }

  async getModelInfo(): Promise<ModelInfoResponse> {
    const result = await this.requestJson(
      `${this.baseUrl}/v1/model-info`,
      { method: 'GET' },
      Math.min(HEALTH_TIMEOUT_MS, this.timeoutMs),
    );
    if (!result.ok) throw this.toHttpError(result);
    return parseModelInfoResponse(result.json);
  }

  private toHttpError(result: JsonResult): InferenceError {
    const parsed = apiErrorResponseSchema.safeParse(result.json);
    if (parsed.success) {
      return new InferenceError(parsed.data.error.code, parsed.data.error.message, { httpStatus: result.status });
    }
    return new InferenceError('HTTP', `Sunucu hata döndürdü (HTTP ${result.status}). Lütfen daha sonra tekrar deneyin.`, {
      httpStatus: result.status,
    });
  }

  /** fetch + gövde okuma; zaman aşımı, iptal ve ağ hatalarını InferenceError'a çevirir. */
  private async requestJson(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    external?: AbortSignal,
  ): Promise<JsonResult> {
    if (external?.aborted) throw new InferenceError('ABORTED', 'Analiz iptal edildi.');

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onExternalAbort = (): void => controller.abort();
    external?.addEventListener('abort', onExternalAbort, { once: true });

    const classify = (error: unknown): InferenceError => {
      if (external?.aborted) return new InferenceError('ABORTED', 'Analiz iptal edildi.', { cause: error });
      if (timedOut) {
        return new InferenceError(
          'TIMEOUT',
          `Sunucu ${Math.round(timeoutMs / 1000)} saniye içinde yanıt vermedi. Bağlantınızı kontrol edip tekrar deneyin.`,
          { cause: error },
        );
      }
      return new InferenceError('NETWORK', NETWORK_MESSAGE_TR, { cause: error });
    };

    try {
      let response: Response;
      try {
        response = await this.fetchImpl(url, { ...init, signal: controller.signal });
      } catch (error) {
        throw classify(error);
      }

      let text: string;
      try {
        text = await response.text();
      } catch (error) {
        throw classify(error);
      }

      let json: unknown = null;
      if (text.length > 0) {
        try {
          json = JSON.parse(text);
        } catch (error) {
          if (response.ok) {
            throw new InferenceError('INVALID_JSON', 'Sunucudan geçerli bir JSON yanıtı alınamadı.', {
              cause: error,
              httpStatus: response.status,
            });
          }
        }
      } else if (response.ok) {
        throw new InferenceError('INVALID_JSON', 'Sunucudan boş yanıt alındı.', { httpStatus: response.status });
      }
      return { status: response.status, ok: response.ok, json };
    } finally {
      clearTimeout(timer);
      external?.removeEventListener('abort', onExternalAbort);
    }
  }
}
