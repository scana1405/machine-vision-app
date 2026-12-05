import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ScanHistoryEntry } from '../../types/analysis';
import type { ThresholdConfig } from '../../types/decision';
import type { EngineId, MockScenarioId } from '../../types/inference';
import { DEFAULT_THRESHOLDS, validateThresholds } from '../decision/DecisionPolicyEngine';
import { getDefaultEngineConfig } from '../inference/InferenceEngineFactory';

/** Tam (birleştirilmiş) ayar kümesi: .env varsayılanları + kullanıcı değişiklikleri. */
export interface PersistedSettings {
  engineMode: EngineId;
  apiBaseUrl: string;
  scenarioId: MockScenarioId;
  thresholds: ThresholdConfig;
}

/** AsyncStorage'da yalnızca kullanıcının Ayarlar'da AÇIKÇA değiştirdiği alanlar tutulur. */
export type PersistedOverrides = Partial<PersistedSettings>;

/** Geçmiş kaydı depolama şema sürümü. */
export const HISTORY_SCHEMA_VERSION = 1 as const;

const KEYS = {
  engineMode: 'tepsi:v1:engineMode',
  apiBaseUrl: 'tepsi:v1:apiBaseUrl',
  scenarioId: 'tepsi:v1:scenarioId',
  thresholds: 'tepsi:v1:thresholds',
  history: 'tepsi:v1:history',
} as const;

export const MAX_HISTORY_ENTRIES = 5;

const ENGINE_IDS: readonly EngineId[] = ['mock', 'rest_api', 'on_device'];
const SCENARIO_IDS: readonly MockScenarioId[] = [
  'standard_tray',
  'ambiguous_tray',
  'unknown_tray',
  'source_discrepancy_tray',
];
const THRESHOLD_KEYS: (keyof ThresholdConfig)[] = [
  'detectionMin',
  'categoryMin',
  'dishConfidentMin',
  'ambiguityMinTop1',
  'ambiguityMinTop2',
  'ambiguityMaxMargin',
];

export function getDefaultSettings(): PersistedSettings {
  const cfg = getDefaultEngineConfig();
  return {
    engineMode: cfg.mode,
    apiBaseUrl: cfg.apiBaseUrl ?? '',
    scenarioId: 'standard_tray',
    thresholds: { ...DEFAULT_THRESHOLDS },
  };
}

async function readJson(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw === null) return undefined;
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

function parseThresholds(value: unknown): ThresholdConfig | null {
  if (typeof value !== 'object' || value === null) return null;
  const obj = value as Record<string, unknown>;
  const out = {} as ThresholdConfig;
  for (const k of THRESHOLD_KEYS) {
    const v = obj[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    out[k] = v;
  }
  return validateThresholds(out).length === 0 ? out : null;
}

export type ApiBaseUrlValidation = { ok: true; url: string } | { ok: false; errorTr: string };

/** Boş veya http(s):// ile başlamayan adresleri reddeder; geçerliyse kırpılmış adresi döner. */
export function validateApiBaseUrl(input: string): ApiBaseUrlValidation {
  const url = input.trim();
  if (url.length === 0) {
    return { ok: false, errorTr: 'Sunucu adresi boş olamaz. Örnek: http://192.168.1.20:8000' };
  }
  if (!/^https?:\/\/\S+$/i.test(url)) {
    return {
      ok: false,
      errorTr: 'Sunucu adresi http:// veya https:// ile başlamalıdır. Örnek: http://192.168.1.20:8000',
    };
  }
  return { ok: true, url };
}

/** Yalnızca kullanıcının kaydettiği (geçerli) alanları okur; .env varsayılanları burada yer almaz. */
export async function loadPersistedOverrides(): Promise<PersistedOverrides> {
  const out: PersistedOverrides = {};
  try {
    const [mode, url, scenario, thr] = await Promise.all([
      readJson(KEYS.engineMode),
      readJson(KEYS.apiBaseUrl),
      readJson(KEYS.scenarioId),
      readJson(KEYS.thresholds),
    ]);
    const engineMode = ENGINE_IDS.find((id) => id === mode);
    if (engineMode) out.engineMode = engineMode;
    if (typeof url === 'string') {
      const v = validateApiBaseUrl(url);
      if (v.ok) out.apiBaseUrl = v.url;
    }
    const scenarioId = SCENARIO_IDS.find((id) => id === scenario);
    if (scenarioId) out.scenarioId = scenarioId;
    const thresholds = parseThresholds(thr);
    if (thresholds) out.thresholds = thresholds;
  } catch {
    // Okunamayan alanlar varsayılana düşer.
  }
  return out;
}

/** Varsayılanların (.env) üzerine yalnızca kaydedilmiş alanları bindirir. */
export function applyOverrides(
  defaults: PersistedSettings,
  overrides: PersistedOverrides,
): PersistedSettings {
  return { ...defaults, ...overrides };
}

export async function loadSettings(): Promise<PersistedSettings> {
  return applyOverrides(getDefaultSettings(), await loadPersistedOverrides());
}

/** Yalnızca verilen (kullanıcı tarafından değiştirilmiş) alanları yazar. */
export async function saveSettings(partial: PersistedOverrides): Promise<void> {
  try {
    const pairs: [string, string][] = [];
    if (partial.engineMode !== undefined) pairs.push([KEYS.engineMode, JSON.stringify(partial.engineMode)]);
    if (partial.apiBaseUrl !== undefined) {
      const v = validateApiBaseUrl(partial.apiBaseUrl);
      if (v.ok) pairs.push([KEYS.apiBaseUrl, JSON.stringify(v.url)]);
    }
    if (partial.scenarioId !== undefined) pairs.push([KEYS.scenarioId, JSON.stringify(partial.scenarioId)]);
    if (partial.thresholds !== undefined) pairs.push([KEYS.thresholds, JSON.stringify(partial.thresholds)]);
    if (pairs.length > 0) await AsyncStorage.multiSet(pairs);
  } catch {
    // Depolama hatası uygulamayı düşürmez.
  }
}

/** Verilen alanların kaydını siler; böylece .env varsayılanı yeniden geçerli olur. */
export async function clearSettings(keys: (keyof PersistedSettings)[]): Promise<void> {
  try {
    if (keys.length > 0) await AsyncStorage.multiRemove(keys.map((k) => KEYS[k]));
  } catch {
    // yoksay
  }
}

/** Sunucu/motor ayarlarını (engineMode, apiBaseUrl) kayıttan siler. */
export async function resetEngineSettingsStorage(): Promise<void> {
  await clearSettings(['engineMode', 'apiBaseUrl']);
}

type StoredHistoryEntry = ScanHistoryEntry & { schemaVersion: typeof HISTORY_SCHEMA_VERSION };

const RESOLUTION_STATES = ['CONFIDENT', 'AMBIGUOUS', 'UNKNOWN_WITH_CATEGORY', 'UNKNOWN'];

/** Sürüm, temel alanlar ve değişmez güvenlik kuralı (UNKNOWN* => alerjen listesi boş olmalı) doğrulanır. */
function isStoredHistoryEntry(v: unknown): v is StoredHistoryEntry {
  if (typeof v !== 'object' || v === null) return false;
  const e = v as Record<string, unknown>;
  if (e.schemaVersion !== HISTORY_SCHEMA_VERSION) return false;
  const r = e.result as Record<string, unknown> | undefined;
  if (
    typeof e.id !== 'string' ||
    typeof e.createdAt !== 'string' ||
    typeof e.dishCount !== 'number' ||
    typeof e.imageUri !== 'string' ||
    typeof r !== 'object' ||
    r === null ||
    !Array.isArray(r.regions)
  ) {
    return false;
  }
  return (r.regions as unknown[]).every((reg) => {
    if (typeof reg !== 'object' || reg === null) return false;
    const res = (reg as Record<string, unknown>).resolution as Record<string, unknown> | undefined;
    if (typeof res !== 'object' || res === null) return false;
    if (typeof res.state !== 'string' || !RESOLUTION_STATES.includes(res.state)) return false;
    if (!Array.isArray(res.allergens)) return false;
    if ((res.state === 'UNKNOWN' || res.state === 'UNKNOWN_WITH_CATEGORY') && res.allergens.length > 0) {
      return false;
    }
    return true;
  });
}

function stripVersion(e: StoredHistoryEntry): ScanHistoryEntry {
  const { schemaVersion: _version, ...entry } = e;
  return entry;
}

export async function loadHistory(): Promise<ScanHistoryEntry[]> {
  const parsed = await readJson(KEYS.history);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(isStoredHistoryEntry).slice(0, MAX_HISTORY_ENTRIES).map(stripVersion);
}

// Okuma-değiştirme-yazma yarışlarını önlemek için tüm geçmiş yazımları tek kuyrukta sıralanır.
let historyQueue: Promise<unknown> = Promise.resolve();

function enqueueHistory<T>(task: () => Promise<T>): Promise<T> {
  const run = historyQueue.then(task, task);
  historyQueue = run.catch(() => undefined);
  return run;
}

/** En yeni başta olacak şekilde ekler; en fazla 5 kayıt tutar. Güncel listeyi döner. */
export function appendHistory(entry: ScanHistoryEntry): Promise<ScanHistoryEntry[]> {
  return enqueueHistory(async () => {
    const current = await loadHistory();
    const next = [entry, ...current.filter((e) => e.id !== entry.id)].slice(0, MAX_HISTORY_ENTRIES);
    try {
      const stored: StoredHistoryEntry[] = next.map((e) => ({
        ...e,
        schemaVersion: HISTORY_SCHEMA_VERSION,
      }));
      await AsyncStorage.setItem(KEYS.history, JSON.stringify(stored));
    } catch {
      // yoksay
    }
    return next;
  });
}

export function clearHistory(): Promise<void> {
  return enqueueHistory(async () => {
    try {
      await AsyncStorage.removeItem(KEYS.history);
    } catch {
      // yoksay
    }
  });
}
