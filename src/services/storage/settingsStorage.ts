import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ScanHistoryEntry } from '../../types/analysis';

/** Uygulama ayarları: .env varsayılanı + kullanıcının Ayarlar ekranından kaydettiği URL. */
export interface PersistedSettings {
  apiBaseUrl: string;
}

export type PersistedOverrides = Partial<PersistedSettings>;

/** Geçmiş kaydı depolama şema sürümü (v2: sunucu tabanlı analiz). */
export const HISTORY_SCHEMA_VERSION = 2 as const;

const KEYS = {
  apiBaseUrl: 'tepsi:v1:apiBaseUrl',
  history: 'tepsi:v2:history',
} as const;

export const MAX_HISTORY_ENTRIES = 5;

export function getDefaultSettings(): PersistedSettings {
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ?? '';
  return { apiBaseUrl };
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

export type ApiBaseUrlValidation = { ok: true; url: string } | { ok: false; errorTr: string };

/** Boş veya http(s):// ile başlamayan adresleri reddeder; geçerliyse kırpılmış adresi döner. */
export function validateApiBaseUrl(input: string): ApiBaseUrlValidation {
  const url = input.trim().replace(/\/+$/, '');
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

/** Yalnızca kullanıcının kaydettiği (geçerli) alanları okur. */
export async function loadPersistedOverrides(): Promise<PersistedOverrides> {
  const out: PersistedOverrides = {};
  try {
    const url = await readJson(KEYS.apiBaseUrl);
    if (typeof url === 'string') {
      const v = validateApiBaseUrl(url);
      if (v.ok) out.apiBaseUrl = v.url;
    }
  } catch {
    // Okunamayan alanlar varsayılana düşer.
  }
  return out;
}

export function applyOverrides(
  defaults: PersistedSettings,
  overrides: PersistedOverrides,
): PersistedSettings {
  return { ...defaults, ...overrides };
}

export async function loadSettings(): Promise<PersistedSettings> {
  return applyOverrides(getDefaultSettings(), await loadPersistedOverrides());
}

export async function saveSettings(partial: PersistedOverrides): Promise<void> {
  try {
    if (partial.apiBaseUrl !== undefined) {
      const v = validateApiBaseUrl(partial.apiBaseUrl);
      if (v.ok) await AsyncStorage.setItem(KEYS.apiBaseUrl, JSON.stringify(v.url));
    }
  } catch {
    // Depolama hatası uygulamayı düşürmez.
  }
}

/** Kaydedilmiş sunucu adresini siler; böylece .env varsayılanı yeniden geçerli olur. */
export async function resetEngineSettingsStorage(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEYS.apiBaseUrl);
  } catch {
    // yoksay
  }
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

let historyQueue: Promise<unknown> = Promise.resolve();

function enqueueHistory<T>(task: () => Promise<T>): Promise<T> {
  const run = historyQueue.then(task, task);
  historyQueue = run.catch(() => undefined);
  return run;
}

/** En yeni başta olacak şekilde ekler; en fazla 5 kayıt tutar. */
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
