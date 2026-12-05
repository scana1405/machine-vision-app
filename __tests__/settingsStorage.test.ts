jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_THRESHOLDS } from '../src/services/decision/DecisionPolicyEngine';
import {
  appendHistory,
  applyOverrides,
  clearHistory,
  clearSettings,
  getDefaultSettings,
  HISTORY_SCHEMA_VERSION,
  loadHistory,
  loadPersistedOverrides,
  loadSettings,
  MAX_HISTORY_ENTRIES,
  saveSettings,
  validateApiBaseUrl,
} from '../src/services/storage/settingsStorage';
import type { ScanHistoryEntry, TrayAnalysisResult } from '../src/types/analysis';

const store = AsyncStorage as unknown as {
  __INTERNAL_MOCK_STORAGE__: Record<string, string>;
  getItem: jest.Mock;
  setItem: jest.Mock;
  multiSet: jest.Mock;
  multiRemove: jest.Mock;
  removeItem: jest.Mock;
  clear: jest.Mock;
};

const KEY_HISTORY = 'tepsi:v1:history';
const ORIGINAL_ENV = { ...process.env };

function makeEntry(id: string, regions: unknown[] = []): ScanHistoryEntry {
  const result = {
    id,
    createdAt: new Date(2026, 0, 1).toISOString(),
    imageUri: `file://${id}.jpg`,
    imageWidth: 100,
    imageHeight: 100,
    engineId: 'mock',
    modelName: 'm',
    modelVersion: '1',
    inferenceTimeMs: 1,
    thresholds: { ...DEFAULT_THRESHOLDS },
    regions,
    discardedRegionCount: 0,
    trayAllergenSummary: [],
  } as unknown as TrayAnalysisResult;
  return { id, createdAt: result.createdAt, dishCount: regions.length, imageUri: result.imageUri, result };
}

const region = (state: string, allergens: unknown[]): unknown => ({ resolution: { state, allergens } });

const MOCKED = ['getItem', 'setItem', 'multiSet', 'multiRemove', 'removeItem'] as const;
const originalImpls = Object.fromEntries(MOCKED.map((k) => [k, store[k].getMockImplementation()]));

beforeEach(async () => {
  for (const k of MOCKED) store[k].mockImplementation(originalImpls[k] as never);
  await store.clear();
  jest.clearAllMocks();
  process.env = { ...ORIGINAL_ENV };
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
  delete process.env.EXPO_PUBLIC_INFERENCE_MODE;
});

afterAll(() => {
  process.env = ORIGINAL_ENV;
});

describe('validateApiBaseUrl', () => {
  it.each(['', '   ', 'ftp://x.y', '192.168.1.20:8000', 'http://', 'http:// bosluk', 'localhost'])(
    '%j reddedilir (Türkçe mesaj)',
    (input) => {
      const v = validateApiBaseUrl(input);
      expect(v.ok).toBe(false);
      if (!v.ok) expect(v.errorTr.length).toBeGreaterThan(10);
    },
  );

  it.each([
    ['http://192.168.1.20:8000', 'http://192.168.1.20:8000'],
    ['  https://api.example.com  ', 'https://api.example.com'],
    ['HTTP://Host:1', 'HTTP://Host:1'],
  ])('%j kabul edilir ve kırpılır', (input, expected) => {
    expect(validateApiBaseUrl(input)).toEqual({ ok: true, url: expected });
  });
});

describe('loadPersistedOverrides / loadSettings', () => {
  it('boş depo -> hiçbir override, varsayılanlar', async () => {
    expect(await loadPersistedOverrides()).toEqual({});
    expect(await loadSettings()).toEqual(getDefaultSettings());
  });

  it('bozuk JSON -> varsayılan (çökmez)', async () => {
    for (const key of ['engineMode', 'apiBaseUrl', 'scenarioId', 'thresholds']) {
      store.__INTERNAL_MOCK_STORAGE__[`tepsi:v1:${key}`] = '{bozuk';
    }
    expect(await loadPersistedOverrides()).toEqual({});
    expect(await loadSettings()).toEqual(getDefaultSettings());
  });

  it('geçersiz eşikler -> varsayılan eşikler', async () => {
    const bad: unknown[] = [
      { ...DEFAULT_THRESHOLDS, detectionMin: 2 },
      { ...DEFAULT_THRESHOLDS, categoryMin: 'x' },
      { detectionMin: 0.5 },
      { ...DEFAULT_THRESHOLDS, ambiguityMinTop1: 0.9, dishConfidentMin: 0.5 },
      null,
      [],
    ];
    for (const b of bad) {
      store.__INTERNAL_MOCK_STORAGE__['tepsi:v1:thresholds'] = JSON.stringify(b);
      const o = await loadPersistedOverrides();
      expect({ b, hasThr: 'thresholds' in o }).toEqual({ b, hasThr: false });
      expect((await loadSettings()).thresholds).toEqual(DEFAULT_THRESHOLDS);
    }
  });

  it('geçerli eşikler okunur', async () => {
    const t = { ...DEFAULT_THRESHOLDS, detectionMin: 0.5 };
    await saveSettings({ thresholds: t });
    expect((await loadSettings()).thresholds).toEqual(t);
  });

  it('geçersiz motor / senaryo / URL değerleri atlanır', async () => {
    store.__INTERNAL_MOCK_STORAGE__['tepsi:v1:engineMode'] = JSON.stringify('quantum');
    store.__INTERNAL_MOCK_STORAGE__['tepsi:v1:scenarioId'] = JSON.stringify('yok');
    store.__INTERNAL_MOCK_STORAGE__['tepsi:v1:apiBaseUrl'] = JSON.stringify('ftp://x');
    expect(await loadPersistedOverrides()).toEqual({});
  });
});

describe('.env varsayılanı ve yalnızca açıkça kaydedilen alanlar', () => {
  it('.env varsayılanı okunur', () => {
    process.env.EXPO_PUBLIC_INFERENCE_MODE = 'rest_api';
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://10.0.0.5:8000';
    expect(getDefaultSettings()).toMatchObject({ engineMode: 'rest_api', apiBaseUrl: 'http://10.0.0.5:8000' });
  });

  it('yalnızca kaydedilen alan .env varsayılanının üzerine biner', async () => {
    process.env.EXPO_PUBLIC_INFERENCE_MODE = 'rest_api';
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://10.0.0.5:8000';
    await saveSettings({ scenarioId: 'unknown_tray' });
    const s = await loadSettings();
    expect(s.scenarioId).toBe('unknown_tray');
    expect(s.engineMode).toBe('rest_api');
    expect(s.apiBaseUrl).toBe('http://10.0.0.5:8000');
    expect(Object.keys(store.__INTERNAL_MOCK_STORAGE__)).toEqual(['tepsi:v1:scenarioId']);
  });

  it('kaydedilmiş alan .env değerini ezer; clearSettings varsayılana döndürür', async () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://10.0.0.5:8000';
    await saveSettings({ apiBaseUrl: 'http://192.168.1.2:9000' });
    expect((await loadSettings()).apiBaseUrl).toBe('http://192.168.1.2:9000');
    await clearSettings(['apiBaseUrl']);
    expect((await loadSettings()).apiBaseUrl).toBe('http://10.0.0.5:8000');
  });

  it('applyOverrides yalnızca verilen alanları değiştirir', () => {
    const d = getDefaultSettings();
    expect(applyOverrides(d, { scenarioId: 'ambiguous_tray' })).toEqual({ ...d, scenarioId: 'ambiguous_tray' });
  });

  it('boş/geçersiz URL kaydedilmez', async () => {
    await saveSettings({ apiBaseUrl: '' });
    await saveSettings({ apiBaseUrl: '   ' });
    await saveSettings({ apiBaseUrl: 'ftp://x' });
    expect(store.__INTERNAL_MOCK_STORAGE__['tepsi:v1:apiBaseUrl']).toBeUndefined();
    expect(store.multiSet).not.toHaveBeenCalled();
  });

  it('URL kırpılarak kaydedilir', async () => {
    await saveSettings({ apiBaseUrl: '  http://a.b:1  ' });
    expect((await loadPersistedOverrides()).apiBaseUrl).toBe('http://a.b:1');
  });
});

describe('history', () => {
  it('en fazla 5 kayıt, en yeni başta', async () => {
    expect(MAX_HISTORY_ENTRIES).toBe(5);
    for (let i = 1; i <= 7; i += 1) await appendHistory(makeEntry(`e${i}`));
    const h = await loadHistory();
    expect(h.map((e) => e.id)).toEqual(['e7', 'e6', 'e5', 'e4', 'e3']);
  });

  it('aynı id tekrar eklenirse çoğalmaz, başa taşınır', async () => {
    await appendHistory(makeEntry('a'));
    await appendHistory(makeEntry('b'));
    await appendHistory(makeEntry('a'));
    expect((await loadHistory()).map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('kayıtlı veride schemaVersion vardır, okumada çıkarılır', async () => {
    await appendHistory(makeEntry('a'));
    const raw = JSON.parse(store.__INTERNAL_MOCK_STORAGE__[KEY_HISTORY] as string) as Record<string, unknown>[];
    expect(raw[0]?.schemaVersion).toBe(HISTORY_SCHEMA_VERSION);
    expect('schemaVersion' in ((await loadHistory())[0] as object)).toBe(false);
  });

  it('schemaVersion !== 1 olan kayıt okumada atılır', async () => {
    await appendHistory(makeEntry('ok'));
    const raw = JSON.parse(store.__INTERNAL_MOCK_STORAGE__[KEY_HISTORY] as string) as Record<string, unknown>[];
    raw.push({ ...raw[0], id: 'v2', schemaVersion: 2 }, { ...raw[0], id: 'nov', schemaVersion: undefined });
    store.__INTERNAL_MOCK_STORAGE__[KEY_HISTORY] = JSON.stringify(raw);
    expect((await loadHistory()).map((e) => e.id)).toEqual(['ok']);
  });

  it.each(['UNKNOWN', 'UNKNOWN_WITH_CATEGORY'])('%s bölgede alerjen taşıyan kayıt okumada atılır', async (state) => {
    await appendHistory(makeEntry('good', [region('CONFIDENT', [{ x: 1 }]), region(state, [])]));
    await appendHistory(makeEntry('leaky', [region(state, [{ allergen: { id: 'gluten' } }])]));
    expect((await loadHistory()).map((e) => e.id)).toEqual(['good']);
  });

  it('CONFIDENT/AMBIGUOUS bölgede alerjen olan kayıt korunur; bozuk yapı atılır', async () => {
    await appendHistory(makeEntry('keep', [region('AMBIGUOUS', [{ a: 1 }])]));
    const raw = JSON.parse(store.__INTERNAL_MOCK_STORAGE__[KEY_HISTORY] as string) as Record<string, unknown>[];
    (raw as unknown[]).push({ schemaVersion: 1, id: 'broken' }, 'çöp', null);
    store.__INTERNAL_MOCK_STORAGE__[KEY_HISTORY] = JSON.stringify(raw);
    expect((await loadHistory()).map((e) => e.id)).toEqual(['keep']);
  });

  it('bozuk JSON / dizi olmayan değer -> []', async () => {
    store.__INTERNAL_MOCK_STORAGE__[KEY_HISTORY] = '{bozuk';
    expect(await loadHistory()).toEqual([]);
    store.__INTERNAL_MOCK_STORAGE__[KEY_HISTORY] = JSON.stringify({ a: 1 });
    expect(await loadHistory()).toEqual([]);
  });

  it('eşzamanlı iki appendHistory kayıp yaratmaz (kuyruk)', async () => {
    const [a, b] = await Promise.all([appendHistory(makeEntry('p1')), appendHistory(makeEntry('p2'))]);
    expect(a.map((e) => e.id)).toEqual(['p1']);
    expect(b.map((e) => e.id)).toEqual(['p2', 'p1']);
    expect((await loadHistory()).map((e) => e.id)).toEqual(['p2', 'p1']);
  });

  it('çok sayıda eşzamanlı ekleme sıralı ve kayıpsız (son 5)', async () => {
    await Promise.all(Array.from({ length: 8 }, (_, i) => appendHistory(makeEntry(`c${i}`))));
    expect((await loadHistory()).map((e) => e.id)).toEqual(['c7', 'c6', 'c5', 'c4', 'c3']);
  });

  it('clearHistory depoyu temizler', async () => {
    await appendHistory(makeEntry('a'));
    await clearHistory();
    expect(await loadHistory()).toEqual([]);
  });
});

describe('AsyncStorage hata fırlatınca çökmez', () => {
  it('okuma hataları', async () => {
    store.getItem.mockRejectedValue(new Error('disk'));
    await expect(loadPersistedOverrides()).resolves.toEqual({});
    await expect(loadSettings()).resolves.toEqual(getDefaultSettings());
    await expect(loadHistory()).resolves.toEqual([]);
  });

  it('yazma hataları', async () => {
    store.multiSet.mockRejectedValue(new Error('disk'));
    store.setItem.mockRejectedValue(new Error('disk'));
    store.multiRemove.mockRejectedValue(new Error('disk'));
    store.removeItem.mockRejectedValue(new Error('disk'));
    await expect(saveSettings({ scenarioId: 'unknown_tray' })).resolves.toBeUndefined();
    await expect(clearSettings(['engineMode'])).resolves.toBeUndefined();
    await expect(appendHistory(makeEntry('x'))).resolves.toEqual([expect.objectContaining({ id: 'x' })]);
    await expect(clearHistory()).resolves.toBeUndefined();
  });

  it('bir yazma hatası sonraki kuyruk işlerini engellemez', async () => {
    store.setItem.mockRejectedValueOnce(new Error('disk'));
    await appendHistory(makeEntry('fail'));
    await appendHistory(makeEntry('next'));
    expect((await loadHistory()).map((e) => e.id)).toContain('next');
  });
});
