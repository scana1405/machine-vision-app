import { create } from 'zustand';
import type { AnalysisProgress, ScanHistoryEntry, TrayAnalysisResult } from '../types/analysis';
import type { ThresholdConfig } from '../types/decision';
import type { EngineId, InferenceEngine, MockScenarioId, ModelInfoResponse } from '../types/inference';
import { DEFAULT_THRESHOLDS, validateThresholds } from '../services/decision/DecisionPolicyEngine';
import { isInferenceError, toUserMessageTr } from '../services/inference/errors';
import { createInferenceEngine } from '../services/inference/InferenceEngineFactory';
import { defaultPipelineDeps } from '../services/pipeline/defaultPipelineDeps';
import {
  DEMO_TRAY_DIMENSIONS,
  DEMO_TRAY_IMAGE_URI,
  runTrayAnalysis,
} from '../services/pipeline/TrayAnalysisPipeline';
import {
  appendHistory,
  clearHistory,
  getDefaultSettings,
  loadHistory,
  loadPersistedOverrides,
  MAX_HISTORY_ENTRIES,
  resetEngineSettingsStorage,
  saveSettings,
  validateApiBaseUrl,
} from '../services/storage/settingsStorage';

export interface AnalysisState {
  status: 'idle' | 'analyzing' | 'done' | 'error';
  progress?: AnalysisProgress;
  sourceImageUri?: string;
  result?: TrayAnalysisResult;
  errorTr?: string;
}

export interface HealthCheckState {
  status: 'idle' | 'checking' | 'ok' | 'fail';
  detailTr?: string;
  modelInfo?: string;
  /** Test edilen REST sunucu adresi (doğrulanmış ya da denenen). */
  testedUrl?: string;
}

export interface StartAnalysisParams {
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  scenarioId?: MockScenarioId;
}

export interface SetThresholdsResult {
  ok: boolean;
  errorsTr: string[];
}

export interface SetApiBaseUrlResult {
  ok: boolean;
  errorTr?: string;
}

export interface AppState {
  hydrated: boolean;
  engineMode: EngineId;
  apiBaseUrl: string;
  scenarioId: MockScenarioId;
  thresholds: ThresholdConfig;
  analysis: AnalysisState;
  history: ScanHistoryEntry[];
  healthCheck: HealthCheckState;
  /** Bağlantı testi başarılı olduktan sonra GET /v1/model-info ile alınan bilgi (önerilen eşikler dahil). */
  modelInfo: ModelInfoResponse | null;

  /** İdempotent: tekrar çağrılırsa aynı hidrasyon sözünü döner. */
  hydrate(): Promise<void>;
  setEngineMode(mode: EngineId): void;
  /** Boş veya http(s):// ile başlamayan adres kaydedilmez ve durum değişmez. */
  setApiBaseUrl(url: string): SetApiBaseUrlResult;
  /** Motor modu ve sunucu adresini .env varsayılanına döndürür; kayıtlı değerleri siler. */
  resetEngineSettings(): Promise<void>;
  setScenario(id: MockScenarioId): void;
  setThresholds(partial: Partial<ThresholdConfig>): SetThresholdsResult;
  resetThresholds(): void;
  /** Moddan bağımsız olarak REST API sunucusunu test eder. */
  testConnection(opts?: { apiBaseUrl?: string }): Promise<void>;
  startAnalysis(params: StartAnalysisParams): Promise<void>;
  startDemoScenario(scenarioId: MockScenarioId): Promise<void>;
  cancelAnalysis(): void;
  openHistoryEntry(id: string): boolean;
  clearAnalysis(): void;
  clearScanHistory(): Promise<void>;
}

type DirtyField = 'engineMode' | 'apiBaseUrl' | 'scenarioId' | 'thresholds' | 'history';

const defaults = getDefaultSettings();
let currentController: AbortController | null = null;
let hydratePromise: Promise<void> | null = null;
let healthToken = 0;

export const useAppStore = create<AppState>((set, get) => {
  // Hidrasyon sürerken kullanıcı veya analiz tarafından değiştirilen alanlar (hidrasyon bunları ezmez).
  const dirty = new Set<DirtyField>();
  let historyCleared = false;

  function invalidateHealth(): void {
    healthToken += 1;
  }

  async function execute(
    engine: InferenceEngine,
    params: StartAnalysisParams,
    scenarioId: MockScenarioId | undefined,
  ): Promise<void> {
    currentController?.abort();
    const controller = new AbortController();
    currentController = controller;
    set({
      analysis: { status: 'analyzing', sourceImageUri: params.imageUri },
    });
    try {
      const result = await runTrayAnalysis({
        imageUri: params.imageUri,
        imageWidth: params.imageWidth,
        imageHeight: params.imageHeight,
        engine,
        thresholds: get().thresholds,
        ...(scenarioId ? { scenarioId } : {}),
        signal: controller.signal,
        onProgress: (progress) => {
          if (currentController === controller) {
            set((s) => ({ analysis: { ...s.analysis, progress } }));
          }
        },
        deps: defaultPipelineDeps,
      });
      if (currentController !== controller) return;
      const entry: ScanHistoryEntry = {
        id: result.id,
        createdAt: result.createdAt,
        dishCount: result.regions.length,
        imageUri: result.imageUri,
        result,
      };
      dirty.add('history');
      set({
        analysis: { status: 'done', sourceImageUri: params.imageUri, result },
        history: [entry, ...get().history.filter((h) => h.id !== entry.id)].slice(
          0,
          MAX_HISTORY_ENTRIES,
        ),
      });
      void appendHistory(entry);
    } catch (error) {
      if (currentController !== controller) return;
      if (isInferenceError(error) && error.code === 'ABORTED') {
        set({ analysis: { status: 'idle' } });
        return;
      }
      set({
        analysis: {
          status: 'error',
          sourceImageUri: params.imageUri,
          errorTr: toUserMessageTr(error),
        },
      });
    } finally {
      if (currentController === controller) currentController = null;
    }
  }

  function failEarly(imageUri: string, error: unknown): void {
    set({
      analysis: { status: 'error', sourceImageUri: imageUri, errorTr: toUserMessageTr(error) },
    });
  }

  return {
    hydrated: false,
    engineMode: defaults.engineMode,
    apiBaseUrl: defaults.apiBaseUrl,
    scenarioId: defaults.scenarioId,
    thresholds: defaults.thresholds,
    analysis: { status: 'idle' },
    history: [],
    healthCheck: { status: 'idle' },
    modelInfo: null,

    hydrate() {
      if (hydratePromise) return hydratePromise;
      hydratePromise = (async () => {
        const [overrides, stored] = await Promise.all([loadPersistedOverrides(), loadHistory()]);
        const patch: Partial<AppState> = { hydrated: true };
        if (overrides.engineMode !== undefined && !dirty.has('engineMode')) {
          patch.engineMode = overrides.engineMode;
        }
        if (overrides.apiBaseUrl !== undefined && !dirty.has('apiBaseUrl')) {
          patch.apiBaseUrl = overrides.apiBaseUrl;
        }
        if (overrides.scenarioId !== undefined && !dirty.has('scenarioId')) {
          patch.scenarioId = overrides.scenarioId;
        }
        if (overrides.thresholds !== undefined && !dirty.has('thresholds')) {
          patch.thresholds = overrides.thresholds;
        }
        if (patch.engineMode !== undefined || patch.apiBaseUrl !== undefined) {
          invalidateHealth();
          patch.healthCheck = { status: 'idle' };
          patch.modelInfo = null;
        }
        // Geçmiş: bellekteki (yeni) kayıtlar önce; depodakiler eklenir. Kullanıcı temizlediyse yüklenmez.
        if (!historyCleared) {
          const seen = new Set<string>();
          patch.history = [...get().history, ...stored]
            .filter((h) => (seen.has(h.id) ? false : (seen.add(h.id), true)))
            .slice(0, MAX_HISTORY_ENTRIES);
        }
        set(patch);
      })();
      return hydratePromise;
    },

    setEngineMode(mode) {
      dirty.add('engineMode');
      invalidateHealth();
      set({ engineMode: mode, healthCheck: { status: 'idle' }, modelInfo: null });
      void saveSettings({ engineMode: mode });
    },

    setApiBaseUrl(url) {
      const v = validateApiBaseUrl(url);
      if (!v.ok) return { ok: false, errorTr: v.errorTr };
      dirty.add('apiBaseUrl');
      invalidateHealth();
      set({ apiBaseUrl: v.url, healthCheck: { status: 'idle' }, modelInfo: null });
      void saveSettings({ apiBaseUrl: v.url });
      return { ok: true };
    },

    async resetEngineSettings() {
      const env = getDefaultSettings();
      dirty.add('engineMode');
      dirty.add('apiBaseUrl');
      invalidateHealth();
      set({
        engineMode: env.engineMode,
        apiBaseUrl: env.apiBaseUrl,
        healthCheck: { status: 'idle' },
        modelInfo: null,
      });
      await resetEngineSettingsStorage();
    },

    setScenario(id) {
      dirty.add('scenarioId');
      set({ scenarioId: id });
      void saveSettings({ scenarioId: id });
    },

    setThresholds(partial) {
      const next: ThresholdConfig = { ...get().thresholds, ...partial };
      const errorsTr = validateThresholds(next);
      if (errorsTr.length > 0) return { ok: false, errorsTr };
      dirty.add('thresholds');
      set({ thresholds: next });
      void saveSettings({ thresholds: next });
      return { ok: true, errorsTr: [] };
    },

    resetThresholds() {
      const next = { ...DEFAULT_THRESHOLDS };
      dirty.add('thresholds');
      set({ thresholds: next });
      void saveSettings({ thresholds: next });
    },

    async testConnection(opts) {
      const token = (healthToken += 1);
      const isStale = (): boolean => token !== healthToken;
      const rawUrl = opts?.apiBaseUrl ?? get().apiBaseUrl;
      const v = validateApiBaseUrl(rawUrl);
      if (!v.ok) {
        set({
          healthCheck: { status: 'fail', detailTr: v.errorTr, testedUrl: rawUrl },
          modelInfo: null,
        });
        return;
      }
      const testedUrl = v.url;
      set({ healthCheck: { status: 'checking', testedUrl }, modelInfo: null });
      try {
        const engine = createInferenceEngine({ mode: 'rest_api', apiBaseUrl: testedUrl });
        const res = await engine.checkHealth();
        if (isStale()) return;
        set({
          healthCheck: {
            status: res.ok ? 'ok' : 'fail',
            detailTr: res.detailTr,
            testedUrl,
            ...(res.modelInfo ? { modelInfo: res.modelInfo } : {}),
          },
        });
        if (res.ok && engine.getModelInfo) {
          try {
            const info = await engine.getModelInfo();
            if (!isStale()) set({ modelInfo: info });
          } catch {
            // model-info alınamazsa sessizce atla.
          }
        }
      } catch (error) {
        if (isStale()) return;
        set({ healthCheck: { status: 'fail', detailTr: toUserMessageTr(error), testedUrl } });
      }
    },

    async startAnalysis(params) {
      const { engineMode, apiBaseUrl, scenarioId } = get();
      const useScenario = engineMode === 'mock' ? (params.scenarioId ?? scenarioId) : undefined;
      let engine: InferenceEngine;
      try {
        engine = createInferenceEngine({
          mode: engineMode,
          apiBaseUrl,
          ...(useScenario ? { scenarioId: useScenario } : {}),
        });
      } catch (error) {
        failEarly(params.imageUri, error);
        return;
      }
      await execute(engine, params, useScenario);
    },

    async startDemoScenario(scenarioId) {
      const params: StartAnalysisParams = {
        imageUri: DEMO_TRAY_IMAGE_URI,
        imageWidth: DEMO_TRAY_DIMENSIONS.width,
        imageHeight: DEMO_TRAY_DIMENSIONS.height,
        scenarioId,
      };
      let engine: InferenceEngine;
      try {
        engine = createInferenceEngine({ mode: 'mock', scenarioId });
      } catch (error) {
        failEarly(params.imageUri, error);
        return;
      }
      await execute(engine, params, scenarioId);
    },

    cancelAnalysis() {
      const c = currentController;
      if (c) {
        c.abort();
        currentController = null;
      }
      if (get().analysis.status === 'analyzing') set({ analysis: { status: 'idle' } });
    },

    openHistoryEntry(id) {
      const entry = get().history.find((h) => h.id === id);
      if (!entry) return false;
      set({
        analysis: { status: 'done', sourceImageUri: entry.imageUri, result: entry.result },
      });
      return true;
    },

    clearAnalysis() {
      set({ analysis: { status: 'idle' } });
    },

    async clearScanHistory() {
      historyCleared = true;
      dirty.add('history');
      set({ history: [] });
      await clearHistory();
    },
  };
});

export const selectIsMockMode = (s: AppState): boolean => s.engineMode === 'mock';
export const selectIsAnalyzing = (s: AppState): boolean => s.analysis.status === 'analyzing';
export const selectAnalysisResult = (s: AppState): TrayAnalysisResult | undefined =>
  s.analysis.result;
