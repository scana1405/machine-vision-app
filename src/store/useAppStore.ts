import { create } from 'zustand';
import type { AnalysisProgress, ScanHistoryEntry, TrayAnalysisResult } from '../types/analysis';
import type { BackendCatalogResponse } from '../types/database';
import type { ModelInfoResponse, TrayBackendClient } from '../types/inference';
import { InferenceError, isInferenceError, toUserMessageTr } from '../services/inference/errors';
import { RestApiInferenceAdapter } from '../services/inference/RestApiInferenceAdapter';
import { defaultPipelineDeps } from '../services/pipeline/defaultPipelineDeps';
import { runTrayAnalysis } from '../services/pipeline/TrayAnalysisPipeline';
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
  testedUrl?: string;
}

export interface CatalogState {
  status: 'idle' | 'loading' | 'done' | 'error';
  data?: BackendCatalogResponse;
  errorTr?: string;
}

export interface StartAnalysisParams {
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
}

export interface SetApiBaseUrlResult {
  ok: boolean;
  errorTr?: string;
}

export interface AppState {
  hydrated: boolean;
  apiBaseUrl: string;
  analysis: AnalysisState;
  history: ScanHistoryEntry[];
  healthCheck: HealthCheckState;
  modelInfo: ModelInfoResponse | null;
  catalog: CatalogState;

  hydrate(): Promise<void>;
  setApiBaseUrl(url: string): SetApiBaseUrlResult;
  resetEngineSettings(): Promise<void>;
  testConnection(opts?: { apiBaseUrl?: string }): Promise<void>;
  fetchCatalog(): Promise<void>;
  startAnalysis(params: StartAnalysisParams): Promise<void>;
  cancelAnalysis(): void;
  openHistoryEntry(id: string): boolean;
  clearAnalysis(): void;
  clearScanHistory(): Promise<void>;
}

type DirtyField = 'apiBaseUrl' | 'history';

const defaults = getDefaultSettings();
let currentController: AbortController | null = null;
let hydratePromise: Promise<void> | null = null;
let healthToken = 0;
let catalogToken = 0;

function createClient(apiBaseUrl: string): TrayBackendClient {
  const v = validateApiBaseUrl(apiBaseUrl);
  if (!v.ok) {
    throw new InferenceError(
      'ENGINE_UNAVAILABLE',
      'Sunucu adresi girilmedi veya geçersiz. Ayarlar ekranından backend adresini (örn. http://192.168.1.20:8000) girin.',
    );
  }
  return new RestApiInferenceAdapter({ baseUrl: v.url });
}

export const useAppStore = create<AppState>((set, get) => {
  const dirty = new Set<DirtyField>();
  let historyCleared = false;

  function invalidateHealth(): void {
    healthToken += 1;
  }

  return {
    hydrated: false,
    apiBaseUrl: defaults.apiBaseUrl,
    analysis: { status: 'idle' },
    history: [],
    healthCheck: { status: 'idle' },
    modelInfo: null,
    catalog: { status: 'idle' },

    hydrate() {
      if (hydratePromise) return hydratePromise;
      hydratePromise = (async () => {
        const [overrides, stored] = await Promise.all([loadPersistedOverrides(), loadHistory()]);
        const patch: Partial<AppState> = { hydrated: true };
        if (overrides.apiBaseUrl !== undefined && !dirty.has('apiBaseUrl')) {
          patch.apiBaseUrl = overrides.apiBaseUrl;
          invalidateHealth();
          patch.healthCheck = { status: 'idle' };
          patch.modelInfo = null;
        }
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

    setApiBaseUrl(url) {
      const v = validateApiBaseUrl(url);
      if (!v.ok) return { ok: false, errorTr: v.errorTr };
      dirty.add('apiBaseUrl');
      invalidateHealth();
      set({
        apiBaseUrl: v.url,
        healthCheck: { status: 'idle' },
        modelInfo: null,
        catalog: { status: 'idle' },
      });
      void saveSettings({ apiBaseUrl: v.url });
      return { ok: true };
    },

    async resetEngineSettings() {
      const env = getDefaultSettings();
      dirty.add('apiBaseUrl');
      invalidateHealth();
      set({
        apiBaseUrl: env.apiBaseUrl,
        healthCheck: { status: 'idle' },
        modelInfo: null,
        catalog: { status: 'idle' },
      });
      await resetEngineSettingsStorage();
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
        const client = new RestApiInferenceAdapter({ baseUrl: testedUrl });
        const res = await client.checkHealth();
        if (isStale()) return;
        set({
          healthCheck: {
            status: res.ok ? 'ok' : 'fail',
            detailTr: res.detailTr,
            testedUrl,
            ...(res.modelInfo ? { modelInfo: res.modelInfo } : {}),
          },
        });
        if (res.ok) {
          try {
            const info = await client.getModelInfo();
            if (!isStale()) set({ modelInfo: info });
          } catch {
            // model-info opsiyonel; alınamazsa atla.
          }
        }
      } catch (error) {
        if (isStale()) return;
        set({ healthCheck: { status: 'fail', detailTr: toUserMessageTr(error), testedUrl } });
      }
    },

    async fetchCatalog() {
      const token = (catalogToken += 1);
      const isStale = (): boolean => token !== catalogToken;
      let client: TrayBackendClient;
      try {
        client = createClient(get().apiBaseUrl);
      } catch (error) {
        set({ catalog: { status: 'error', errorTr: toUserMessageTr(error) } });
        return;
      }
      set({ catalog: { status: 'loading' } });
      try {
        const data = await client.getCatalog();
        if (isStale()) return;
        set({ catalog: { status: 'done', data } });
      } catch (error) {
        if (isStale()) return;
        set({ catalog: { status: 'error', errorTr: toUserMessageTr(error) } });
      }
    },

    async startAnalysis(params) {
      let client: TrayBackendClient;
      try {
        client = createClient(get().apiBaseUrl);
      } catch (error) {
        set({
          analysis: { status: 'error', sourceImageUri: params.imageUri, errorTr: toUserMessageTr(error) },
        });
        return;
      }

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
          client,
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

export const selectIsAnalyzing = (s: AppState): boolean => s.analysis.status === 'analyzing';
export const selectAnalysisResult = (s: AppState): TrayAnalysisResult | undefined =>
  s.analysis.result;
