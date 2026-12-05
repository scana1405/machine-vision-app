import type {
  HealthCheckResult,
  InferenceEngine,
  InferenceRequest,
  MockScenarioId,
  RawTrayInferenceResponse,
} from '../../types/inference';
import { InferenceError } from './errors';
import { MOCK_SCENARIOS } from './mockScenarios';
import { parseRawTrayInferenceResponse } from './schemas';

export interface MockAdapterOptions {
  scenarioId: MockScenarioId;
  /** Simüle edilen gecikme (ms). Varsayılan 650. */
  latencyMs?: number;
}

const abortedError = (): InferenceError =>
  new InferenceError('ABORTED', 'Analiz iptal edildi.');

/** Model olmadan 4 demo senaryosunu sunan adapter. */
export class MockInferenceAdapter implements InferenceEngine {
  readonly id = 'mock' as const;
  readonly displayNameTr = 'Mock (Demo)';
  private scenarioId: MockScenarioId;
  private readonly latencyMs: number;

  constructor({ scenarioId, latencyMs = 650 }: MockAdapterOptions) {
    this.scenarioId = scenarioId;
    this.latencyMs = latencyMs;
  }

  setScenario(id: MockScenarioId): void {
    this.scenarioId = id;
  }

  getScenario(): MockScenarioId {
    return this.scenarioId;
  }

  async analyzeTray(request: InferenceRequest): Promise<RawTrayInferenceResponse> {
    const started = Date.now();
    const { signal } = request;
    if (signal?.aborted) throw abortedError();

    await new Promise<void>((resolve, reject) => {
      const onAbort = (): void => {
        clearTimeout(timer);
        reject(abortedError());
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      }, this.latencyMs);
      signal?.addEventListener('abort', onAbort, { once: true });
    });

    const scenario = MOCK_SCENARIOS[this.scenarioId];
    const copy = JSON.parse(JSON.stringify(scenario.response)) as Record<string, unknown>;
    return parseRawTrayInferenceResponse({
      ...copy,
      inferenceTimeMs: Math.max(0, Date.now() - started),
      imageDimensions: { width: request.imageWidth, height: request.imageHeight },
    });
  }

  async checkHealth(): Promise<HealthCheckResult> {
    return {
      ok: true,
      detailTr: 'Demo senaryoları etkin. Gerçek bir model kullanılmıyor.',
      modelInfo: `mock-demo (${MOCK_SCENARIOS[this.scenarioId].titleTr})`,
    };
  }
}
