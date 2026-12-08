import type { BackendCatalogResponse } from '../../types/database';
import type {
  BackendTrayAnalysisResponse,
  HealthCheckResult,
  InferenceRequest,
  ModelInfoResponse,
  TrayBackendClient,
} from '../../types/inference';
import { InferenceError, isInferenceError } from './errors';
import {
  apiErrorResponseSchema,
  parseBackendCatalogResponse,
  parseBackendTrayAnalysisResponse,
  parseHealthResponse,
  parseModelInfoResponse,
} from './schemas';

export interface RestApiAdapterOptions {
  baseUrl: string;
  /** analyze-tray zaman aşımı (ms). Varsayılan 30000. */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export const SUPPORTED_SCHEMA_VERSIONS = new Set(['1.0.0', '2.0.0']);
const HEALTH_TIMEOUT_MS = 5000;
const CATALOG_TIMEOUT_MS = 10000;

const NETWORK_MESSAGE_TR =
  'Sunucuya ulaşılamadı. Telefon ve sunucunun aynı ağda olduğundan ve Ayarlar ekranındaki adresin doğru olduğundan emin olun.';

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

function normalizeFileUri(uri: string): string {
  return uri.startsWith('/') ? `file://${uri}` : uri;
}

function parseResponseText(status: number, ok: boolean, text: string): JsonResult {
  let json: unknown = null;
  if (text.length > 0) {
    try {
      json = JSON.parse(text);
    } catch (error) {
      if (ok) {
        throw new InferenceError('INVALID_JSON', 'Sunucudan geçerli bir JSON yanıtı alınamadı.', {
          cause: error,
          httpStatus: status,
        });
      }
    }
  } else if (ok) {
    throw new InferenceError('INVALID_JSON', 'Sunucudan boş yanıt alındı.', { httpStatus: status });
  }
  return { status, ok, json };
}

export class RestApiInferenceAdapter implements TrayBackendClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly hasCustomFetch: boolean;

  constructor({ baseUrl, timeoutMs = 30000, fetchImpl }: RestApiAdapterOptions) {
    this.baseUrl = baseUrl.trim().replace(/\/+$/, '');
    this.timeoutMs = timeoutMs;
    this.hasCustomFetch = Boolean(fetchImpl);
    this.fetchImpl = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  async analyzeTray(request: InferenceRequest): Promise<BackendTrayAnalysisResponse> {
    const form = new FormData();
    const part: RnFilePart = {
      uri: normalizeFileUri(request.imageUri),
      name: 'tray.jpg',
      type: 'image/jpeg',
    };
    form.append('image', part as unknown as Blob);

    const url = `${this.baseUrl}/v1/analyze-tray`;
    const result =
      !this.hasCustomFetch && typeof XMLHttpRequest !== 'undefined'
        ? await this.uploadWithXhr(url, form, this.timeoutMs, request.signal)
        : await this.requestJson(url, { method: 'POST', body: form }, this.timeoutMs, request.signal);

    if (!result.ok) throw this.toHttpError(result);
    return parseBackendTrayAnalysisResponse(result.json);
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
      if (!SUPPORTED_SCHEMA_VERSIONS.has(health.schemaVersion)) {
        return {
          ok: false,
          detailTr: `Sunucu sözleşme sürümü (${health.schemaVersion}) uygulamayla uyumsuz; beklenen 1.0.0 veya 2.0.0.`,
        };
      }
      return {
        ok: true,
        detailTr: 'Bağlantı başarılı. Sunucu ve model hazır.',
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

  async getCatalog(signal?: AbortSignal): Promise<BackendCatalogResponse> {
    const result = await this.requestJson(
      `${this.baseUrl}/v1/dishes`,
      { method: 'GET' },
      Math.min(CATALOG_TIMEOUT_MS, this.timeoutMs),
      signal,
    );
    if (!result.ok) throw this.toHttpError(result);
    return parseBackendCatalogResponse(result.json);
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

  /** React Native Android'de multipart FormData yüklemesi için doğrudan XMLHttpRequest kullanır. */
  private uploadWithXhr(
    url: string,
    form: FormData,
    timeoutMs: number,
    external?: AbortSignal,
  ): Promise<JsonResult> {
    if (external?.aborted) {
      return Promise.reject(new InferenceError('ABORTED', 'Analiz iptal edildi.'));
    }
    return new Promise<JsonResult>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let settled = false;

      const finish = (fn: () => void): void => {
        if (settled) return;
        settled = true;
        external?.removeEventListener('abort', onAbort);
        fn();
      };

      const onAbort = (): void => {
        try {
          xhr.abort();
        } catch {
          // yoksay
        }
        finish(() => reject(new InferenceError('ABORTED', 'Analiz iptal edildi.')));
      };

      external?.addEventListener('abort', onAbort, { once: true });

      xhr.open('POST', url);
      xhr.timeout = timeoutMs;
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.onload = () => {
        finish(() => {
          const status = xhr.status;
          const ok = status >= 200 && status < 300;
          try {
            resolve(parseResponseText(status, ok, xhr.responseText ?? ''));
          } catch (err) {
            reject(err);
          }
        });
      };

      xhr.ontimeout = () => {
        finish(() =>
          reject(
            new InferenceError(
              'TIMEOUT',
              `Sunucu ${Math.round(timeoutMs / 1000)} saniye içinde yanıt vermedi. Bağlantınızı kontrol edip tekrar deneyin.`,
            ),
          ),
        );
      };

      xhr.onerror = () => {
        finish(() =>
          reject(
            new InferenceError(
              'NETWORK',
              `${NETWORK_MESSAGE_TR} (XHR durum: ${xhr.status}, hazır: ${xhr.readyState})`,
            ),
          ),
        );
      };

      xhr.onabort = () => {
        finish(() => reject(new InferenceError('ABORTED', 'Analiz iptal edildi.')));
      };

      try {
        xhr.send(form as unknown as Document);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        finish(() => reject(new InferenceError('NETWORK', `${NETWORK_MESSAGE_TR} (${msg})`, { cause: error })));
      }
    });
  }

  /** fetch + gövde okuma; zaman aşımı, iptal ve ağ hatalarını InferenceError'a çevirir. */
  private async requestJson(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    external?: AbortSignal,
  ): Promise<JsonResult> {
    if (external?.aborted) throw new InferenceError('ABORTED', 'İstek iptal edildi.');

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onExternalAbort = (): void => controller.abort();
    external?.addEventListener('abort', onExternalAbort, { once: true });

    const classify = (error: unknown): InferenceError => {
      if (external?.aborted) return new InferenceError('ABORTED', 'İstek iptal edildi.', { cause: error });
      if (timedOut) {
        return new InferenceError(
          'TIMEOUT',
          `Sunucu ${Math.round(timeoutMs / 1000)} saniye içinde yanıt vermedi. Bağlantınızı kontrol edip tekrar deneyin.`,
          { cause: error },
        );
      }
      const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
      return new InferenceError('NETWORK', `${NETWORK_MESSAGE_TR}${detail}`, { cause: error });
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

      return parseResponseText(response.status, response.ok, text);
    } finally {
      clearTimeout(timer);
      external?.removeEventListener('abort', onExternalAbort);
    }
  }
}
