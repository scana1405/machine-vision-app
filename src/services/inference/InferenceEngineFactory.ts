import type { EngineId, InferenceEngine, MockScenarioId } from '../../types/inference';
import { InferenceError } from './errors';
import { MockInferenceAdapter } from './MockInferenceAdapter';
import { OnDeviceInferenceAdapter } from './OnDeviceInferenceAdapter';
import { RestApiInferenceAdapter } from './RestApiInferenceAdapter';

export interface EngineConfig {
  mode: EngineId;
  apiBaseUrl?: string;
  scenarioId?: MockScenarioId;
  timeoutMs?: number;
}

const ENGINE_IDS: readonly EngineId[] = ['mock', 'rest_api', 'on_device'];

export function createInferenceEngine(config: EngineConfig): InferenceEngine {
  switch (config.mode) {
    case 'mock':
      return new MockInferenceAdapter({ scenarioId: config.scenarioId ?? 'standard_tray' });
    case 'rest_api': {
      const baseUrl = config.apiBaseUrl?.trim();
      if (!baseUrl) {
        throw new InferenceError(
          'ENGINE_UNAVAILABLE',
          'REST API modu için sunucu adresi girilmedi. Ayarlar ekranından adresi (örn. http://192.168.1.20:8000) girin.',
        );
      }
      return new RestApiInferenceAdapter(
        config.timeoutMs !== undefined ? { baseUrl, timeoutMs: config.timeoutMs } : { baseUrl },
      );
    }
    case 'on_device':
      return new OnDeviceInferenceAdapter();
    default:
      throw new InferenceError('ENGINE_UNAVAILABLE', 'Bilinmeyen çıkarım motoru seçildi.');
  }
}

/** EXPO_PUBLIC_INFERENCE_MODE ve EXPO_PUBLIC_API_BASE_URL ortam değişkenlerinden varsayılan yapılandırma. */
export function getDefaultEngineConfig(): EngineConfig {
  const rawMode = process.env.EXPO_PUBLIC_INFERENCE_MODE?.trim();
  const mode: EngineId = ENGINE_IDS.find((id) => id === rawMode) ?? 'mock';
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  return apiBaseUrl ? { mode, apiBaseUrl } : { mode };
}
