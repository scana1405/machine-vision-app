/// <reference types="node" />
import * as fs from 'fs';
import * as path from 'path';
import type { HealthCheckResult, InferenceEngine, InferenceRequest, MockScenarioId, ModelInfoResponse, RawTrayInferenceResponse } from '../src/types/inference';
import type { EngineConfig } from '../src/services/inference/InferenceEngineFactory';
import type { InferenceError as InferenceErrorClass } from '../src/services/inference/errors';
import { MOCK_SCENARIOS } from '../src/services/inference/mockScenarios';
import { DEFAULT_THRESHOLDS } from '../src/services/decision/DecisionPolicyEngine';
import { DEMO_TRAY_DIMENSIONS, DEMO_TRAY_IMAGE_URI } from '../src/services/pipeline/TrayAnalysisPipeline';

// Expo bağımlı modüller: gerçek expo-image-manipulator yüklenmez.
jest.mock('../src/services/pipeline/defaultPipelineDeps', () => ({
  defaultPipelineDeps: {
    preprocessImage: jest.fn(async (uri: string) => ({ uri, width: 800, height: 600 })),
    cropThumbnail: jest.fn(async () => 'file://thumb.jpg'),
  },
}));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), notificationAsync: jest.fn() }), { virtual: true });
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/**
 * Store yalnızca factory ile engine yaratır; testte factory sarılır: varsayılan olarak mock motoru
 * 0 ms gecikmeyle üretir, mockHooks.create ile özel (kontrollü) motor enjekte edilebilir.
 */
const mockHooks: { create: ((cfg: EngineConfig) => InferenceEngine) | null } = { create: null };
jest.mock('../src/services/inference/InferenceEngineFactory', () => {
  const actual = jest.requireActual('../src/services/inference/InferenceEngineFactory');
  const { MockInferenceAdapter } = jest.requireActual('../src/services/inference/MockInferenceAdapter');
  return {
    ...actual,
    createInferenceEngine: (cfg: EngineConfig) => {
      if (mockHooks.create) return mockHooks.create(cfg);
      if (cfg.mode === 'mock') return new MockInferenceAdapter({ scenarioId: cfg.scenarioId ?? 'standard_tray', latencyMs: 0 });
      return actual.createInferenceEngine(cfg);
    },
  };
});

type StoreModule = typeof import('../src/store/useAppStore');
interface AsyncStorageMock {
  __INTERNAL_MOCK_STORAGE__: Record<string, string>;
  getItem: jest.Mock;
  multiSet: jest.Mock;
  setItem: jest.Mock;
}

/** resetModules sonrası store'un kullandığı errors modülü (instanceof için aynı sınıf örneği şart). */
let InferenceError: typeof InferenceErrorClass;

function freshStore(): { useAppStore: StoreModule['useAppStore']; storage: AsyncStorageMock } {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('../src/store/useAppStore') as StoreModule;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  InferenceError = (require('../src/services/inference/errors') as { InferenceError: typeof InferenceErrorClass }).InferenceError;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const asModule = require('@react-native-async-storage/async-storage') as { default?: AsyncStorageMock } & AsyncStorageMock;
  const storage = asModule.default ?? asModule;
  return { useAppStore: mod.useAppStore, storage };
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve(v: T): void;
  reject(e: unknown): void;
}
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await new Promise<void>((r) => setImmediate(r));
};

function rawFor(id: MockScenarioId): RawTrayInferenceResponse {
  return JSON.parse(JSON.stringify(MOCK_SCENARIOS[id].response)) as RawTrayInferenceResponse;
}

const demoParams = (scenarioId: MockScenarioId) => ({
  imageUri: DEMO_TRAY_IMAGE_URI,
  imageWidth: DEMO_TRAY_DIMENSIONS.width,
  imageHeight: DEMO_TRAY_DIMENSIONS.height,
  scenarioId,
});

function engineWith(over: Partial<InferenceEngine> & { analyze?: (r: InferenceRequest) => Promise<RawTrayInferenceResponse> }): InferenceEngine {
  return {
    id: 'mock',
    displayNameTr: 'Test',
    analyzeTray: over.analyze ?? (async () => rawFor('standard_tray')),
    checkHealth: over.checkHealth ?? (async () => ({ ok: true, detailTr: 'ok' })),
    ...(over.getModelInfo ? { getModelInfo: over.getModelInfo } : {}),
  };
}

beforeEach(() => {
  mockHooks.create = null;
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
  delete process.env.EXPO_PUBLIC_INFERENCE_MODE;
});

describe('useAppStore: kaynak denetimi', () => {
  it('store adapter sınıflarını import etmez; yalnızca factory kullanır', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'store', 'useAppStore.ts'), 'utf8');
    const importLines = src.split('\n').filter((l) => /^\s*(import|export)\b.*\bfrom\b|^\s*\}\s*from\b/.test(l));
    const joined = importLines.join('\n');
    expect(joined).not.toMatch(/MockInferenceAdapter|RestApiInferenceAdapter|OnDeviceInferenceAdapter/);
    expect(src).not.toMatch(/new\s+(Mock|RestApi|OnDevice)InferenceAdapter/);
    expect(src).toMatch(/createInferenceEngine/);
    expect(src).toMatch(/InferenceEngineFactory/);
  });
});

describe('useAppStore: analiz', () => {
  it("startDemoScenario('unknown_tray') -> done; UNKNOWN* bölgelerde allergens []", async () => {
    const { useAppStore, storage } = freshStore();
    await useAppStore.getState().startDemoScenario('unknown_tray');
    const s = useAppStore.getState();
    expect(s.analysis.status).toBe('done');
    expect(s.analysis.errorTr).toBeUndefined();
    const regions = s.analysis.result!.regions;
    expect(regions.length).toBeGreaterThan(0);
    const unknowns = regions.filter((r) => r.state === 'UNKNOWN' || r.state === 'UNKNOWN_WITH_CATEGORY');
    expect(unknowns.length).toBeGreaterThanOrEqual(2);
    for (const r of unknowns) {
      expect(r.resolution.allergens).toEqual([]);
      expect(r.resolution.requiresStaffConsultation).toBe(true);
    }
    expect(s.analysis.result!.scenarioId).toBe('unknown_tray');
    expect(s.history).toHaveLength(1);
    await flush();
    expect(storage.__INTERNAL_MOCK_STORAGE__['tepsi:v1:history']).toBeDefined();
  });

  it('cancelAnalysis -> idle, errorTr yok; geç dönen sonuç durumu ezmez', async () => {
    const { useAppStore } = freshStore();
    const gate = deferred<RawTrayInferenceResponse>();
    mockHooks.create = () => engineWith({ analyze: () => gate.promise });
    const p = useAppStore.getState().startAnalysis(demoParams('standard_tray'));
    await flush();
    expect(useAppStore.getState().analysis.status).toBe('analyzing');
    useAppStore.getState().cancelAnalysis();
    expect(useAppStore.getState().analysis.status).toBe('idle');
    expect(useAppStore.getState().analysis.errorTr).toBeUndefined();
    gate.resolve(rawFor('standard_tray'));
    await p;
    await flush();
    expect(useAppStore.getState().analysis.status).toBe('idle');
    expect(useAppStore.getState().analysis.errorTr).toBeUndefined();
    expect(useAppStore.getState().analysis.result).toBeUndefined();
    expect(useAppStore.getState().history).toEqual([]);
  });

  it('ABORTED hatası fırlatan motor -> idle (hata mesajı yok)', async () => {
    const { useAppStore } = freshStore();
    mockHooks.create = () =>
      engineWith({ analyze: async () => { throw new InferenceError('ABORTED', 'Analiz iptal edildi.'); } });
    await useAppStore.getState().startAnalysis(demoParams('standard_tray'));
    expect(useAppStore.getState().analysis.status).toBe('idle');
    expect(useAppStore.getState().analysis.errorTr).toBeUndefined();
  });

  it('motor hatası -> status error ve Türkçe errorTr', async () => {
    const { useAppStore } = freshStore();
    mockHooks.create = () =>
      engineWith({ analyze: async () => { throw new InferenceError('NETWORK', 'Model sunucusuna ulaşılamadı.'); } });
    await useAppStore.getState().startAnalysis(demoParams('standard_tray'));
    expect(useAppStore.getState().analysis.status).toBe('error');
    expect(useAppStore.getState().analysis.errorTr).toBe('Model sunucusuna ulaşılamadı.');
  });

  it('ikinci analiz birinciden önce biterse birincinin sonucu ikincinin üzerine yazmaz', async () => {
    const { useAppStore } = freshStore();
    const first = deferred<RawTrayInferenceResponse>();
    let call = 0;
    mockHooks.create = () => {
      call += 1;
      // Birinci motor iptal sinyalini YOK sayar (en kötü durum); koruma store'da olmalı.
      return call === 1 ? engineWith({ analyze: () => first.promise }) : engineWith({ analyze: async () => rawFor('ambiguous_tray') });
    };
    const p1 = useAppStore.getState().startAnalysis(demoParams('unknown_tray'));
    await flush();
    const p2 = useAppStore.getState().startAnalysis(demoParams('ambiguous_tray'));
    await p2;
    expect(useAppStore.getState().analysis.status).toBe('done');
    const secondResult = useAppStore.getState().analysis.result!;
    expect(secondResult.scenarioId).toBe('ambiguous_tray');

    first.resolve(rawFor('unknown_tray'));
    await p1;
    await flush();
    const s = useAppStore.getState();
    expect(s.analysis.status).toBe('done');
    expect(s.analysis.result).toBe(secondResult);
    expect(s.history.map((h) => h.id)).toEqual([secondResult.id]);
  });

  it('birinci analiz hata ile biterse ikincinin durumu bozulmaz', async () => {
    const { useAppStore } = freshStore();
    const first = deferred<RawTrayInferenceResponse>();
    let call = 0;
    mockHooks.create = () => {
      call += 1;
      return call === 1 ? engineWith({ analyze: () => first.promise }) : engineWith({ analyze: async () => rawFor('standard_tray') });
    };
    const p1 = useAppStore.getState().startAnalysis(demoParams('standard_tray'));
    await flush();
    await useAppStore.getState().startAnalysis(demoParams('standard_tray'));
    first.reject(new InferenceError('NETWORK', 'eski hata'));
    await p1;
    await flush();
    expect(useAppStore.getState().analysis.status).toBe('done');
    expect(useAppStore.getState().analysis.errorTr).toBeUndefined();
  });

  it('REST modu adres yoksa startAnalysis -> error (motor fabrikası hatası)', async () => {
    const { useAppStore } = freshStore();
    mockHooks.create = null;
    useAppStore.getState().setEngineMode('rest_api');
    await useAppStore.getState().startAnalysis(demoParams('standard_tray'));
    expect(useAppStore.getState().analysis.status).toBe('error');
    expect((useAppStore.getState().analysis.errorTr ?? '').length).toBeGreaterThan(10);
  });
});

describe('useAppStore: ayarlar', () => {
  it('setApiBaseUrl geçersiz -> {ok:false} ve durum / depo değişmez', () => {
    const { useAppStore, storage } = freshStore();
    useAppStore.getState().setApiBaseUrl('http://good:1');
    storage.multiSet.mockClear();
    const before = useAppStore.getState();
    for (const bad of ['', '   ', 'ftp://x', 'sunucu:8000']) {
      const r = useAppStore.getState().setApiBaseUrl(bad);
      expect(r.ok).toBe(false);
      expect((r.errorTr ?? '').length).toBeGreaterThan(5);
    }
    const after = useAppStore.getState();
    expect(after.apiBaseUrl).toBe('http://good:1');
    expect(after.healthCheck).toBe(before.healthCheck);
    expect(after.modelInfo).toBe(before.modelInfo);
    expect(storage.multiSet).not.toHaveBeenCalled();
  });

  it('setApiBaseUrl geçerli -> kırpılır, kaydedilir, sağlık durumu sıfırlanır', async () => {
    const { useAppStore, storage } = freshStore();
    expect(useAppStore.getState().setApiBaseUrl('  http://a.b:1  ')).toEqual({ ok: true });
    expect(useAppStore.getState().apiBaseUrl).toBe('http://a.b:1');
    expect(useAppStore.getState().healthCheck.status).toBe('idle');
    await flush();
    expect(storage.__INTERNAL_MOCK_STORAGE__['tepsi:v1:apiBaseUrl']).toBe(JSON.stringify('http://a.b:1'));
  });

  it('setThresholds geçersiz -> reddedilir, eşikler ve depo değişmez', async () => {
    const { useAppStore, storage } = freshStore();
    const before = useAppStore.getState().thresholds;
    const invalid = [
      { detectionMin: 1.5 },
      { detectionMin: -0.1 },
      { dishConfidentMin: Number.NaN },
      { ambiguityMinTop1: 0.9, dishConfidentMin: 0.5 },
    ];
    for (const partial of invalid) {
      const r = useAppStore.getState().setThresholds(partial);
      expect({ partial, ok: r.ok }).toEqual({ partial, ok: false });
      expect(r.errorsTr.length).toBeGreaterThan(0);
    }
    expect(useAppStore.getState().thresholds).toEqual(before);
    expect(useAppStore.getState().thresholds).toEqual(DEFAULT_THRESHOLDS);
    await flush();
    expect(storage.__INTERNAL_MOCK_STORAGE__['tepsi:v1:thresholds']).toBeUndefined();
  });

  it('setThresholds geçerli -> uygulanır ve kaydedilir; resetThresholds varsayılana döner', async () => {
    const { useAppStore } = freshStore();
    expect(useAppStore.getState().setThresholds({ detectionMin: 0.5 })).toEqual({ ok: true, errorsTr: [] });
    expect(useAppStore.getState().thresholds.detectionMin).toBe(0.5);
    useAppStore.getState().resetThresholds();
    expect(useAppStore.getState().thresholds).toEqual(DEFAULT_THRESHOLDS);
  });
});

describe('useAppStore: testConnection (her zaman REST sunucusunu test eder)', () => {
  const healthOk = (): HealthCheckResult => ({ ok: true, detailTr: 'Bağlantı başarılı. Model hazır.', modelInfo: 'x v1' });
  const info = (): ModelInfoResponse => ({
    modelName: 'x',
    modelVersion: '1',
    supportedCategories: ['corba'],
    supportedDishIds: [],
    recommendedThresholds: { ...DEFAULT_THRESHOLDS },
  });
  const restEngine = (over: Parameters<typeof engineWith>[0]): InferenceEngine => ({
    ...engineWith(over),
    id: 'rest_api',
  });
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('mock modda REST motorunu yaratır, mock motorunu çağırmaz; sunucuya ulaşılamazsa fail (asla ok)', async () => {
    const { useAppStore } = freshStore();
    useAppStore.getState().setApiBaseUrl('http://down:1');
    expect(useAppStore.getState().engineMode).toBe('mock');
    const fetchMock = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const modes: string[] = [];
    // Gerçek factory'yi (REST adapter) kullan, yalnızca istenen modu kaydet.
    const actualFactory = jest.requireActual('../src/services/inference/InferenceEngineFactory') as typeof import('../src/services/inference/InferenceEngineFactory');
    mockHooks.create = (cfg) => {
      modes.push(cfg.mode);
      return actualFactory.createInferenceEngine(cfg);
    };
    await useAppStore.getState().testConnection();
    const h = useAppStore.getState().healthCheck;
    expect(modes).toEqual(['rest_api']);
    expect(fetchMock).toHaveBeenCalled();
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('http://down:1/v1/health');
    expect(h.status).toBe('fail');
    expect(h.status).not.toBe('ok');
    expect(h.testedUrl).toBe('http://down:1');
    expect((h.detailTr ?? '').length).toBeGreaterThan(5);
    expect(useAppStore.getState().modelInfo).toBeNull();
  });

  it('mock modda motor olarak mock adapter hiç yaratılmaz (cfg.mode her zaman rest_api)', async () => {
    const { useAppStore } = freshStore();
    useAppStore.getState().setApiBaseUrl('http://srv:1');
    const cfgs: EngineConfig[] = [];
    mockHooks.create = (cfg) => {
      cfgs.push(cfg);
      return restEngine({ checkHealth: async () => ({ ok: false, detailTr: 'kapalı' }) });
    };
    await useAppStore.getState().testConnection();
    expect(cfgs).toEqual([{ mode: 'rest_api', apiBaseUrl: 'http://srv:1' }]);
    expect(useAppStore.getState().healthCheck).toMatchObject({ status: 'fail', testedUrl: 'http://srv:1' });
  });

  it('opts.apiBaseUrl verilince o URL test edilir ve testedUrl\'ye yazılır (durumdaki URL değişmez)', async () => {
    const { useAppStore } = freshStore();
    useAppStore.getState().setApiBaseUrl('http://saved:1');
    const cfgs: EngineConfig[] = [];
    mockHooks.create = (cfg) => {
      cfgs.push(cfg);
      return restEngine({ checkHealth: async () => healthOk() });
    };
    await useAppStore.getState().testConnection({ apiBaseUrl: '  http://typed:9  ' });
    expect(cfgs[0]).toEqual({ mode: 'rest_api', apiBaseUrl: 'http://typed:9' });
    expect(useAppStore.getState().healthCheck).toMatchObject({ status: 'ok', testedUrl: 'http://typed:9' });
    expect(useAppStore.getState().apiBaseUrl).toBe('http://saved:1');
  });

  it.each(['', '   ', 'ftp://x', 'sunucu:8000'])('geçersiz URL %j: factory ve ağ çağrılmaz, status fail', async (bad) => {
    const { useAppStore } = freshStore();
    const factory = jest.fn((): InferenceEngine => restEngine({}));
    mockHooks.create = factory;
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await useAppStore.getState().testConnection({ apiBaseUrl: bad });
    expect(factory).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    const h = useAppStore.getState().healthCheck;
    expect(h.status).toBe('fail');
    expect((h.detailTr ?? '').length).toBeGreaterThan(10);
    expect(h.testedUrl).toBe(bad);
    expect(useAppStore.getState().modelInfo).toBeNull();
  });

  it('opts verilmez ve kayıtlı URL boşsa fail, ağ yok', async () => {
    const { useAppStore } = freshStore();
    const factory = jest.fn((): InferenceEngine => restEngine({}));
    mockHooks.create = factory;
    await useAppStore.getState().testConnection();
    expect(factory).not.toHaveBeenCalled();
    expect(useAppStore.getState().healthCheck.status).toBe('fail');
  });

  it('ilk istek geç dönerken ayar değişirse sonuç uygulanmaz', async () => {
    const { useAppStore } = freshStore();
    useAppStore.getState().setApiBaseUrl('http://old:1');
    const gate = deferred<HealthCheckResult>();
    mockHooks.create = () => restEngine({ checkHealth: () => gate.promise });
    const p = useAppStore.getState().testConnection();
    await flush();
    expect(useAppStore.getState().healthCheck.status).toBe('checking');
    expect(useAppStore.getState().healthCheck.testedUrl).toBe('http://old:1');
    useAppStore.getState().setApiBaseUrl('http://new:2');
    expect(useAppStore.getState().healthCheck.status).toBe('idle');
    gate.resolve(healthOk());
    await p;
    await flush();
    expect(useAppStore.getState().healthCheck.status).toBe('idle');
    expect(useAppStore.getState().healthCheck.detailTr).toBeUndefined();
    expect(useAppStore.getState().modelInfo).toBeNull();
  });

  it('eski istek hata ile dönse de güncel durum bozulmaz', async () => {
    const { useAppStore } = freshStore();
    useAppStore.getState().setApiBaseUrl('http://old:1');
    const gate = deferred<HealthCheckResult>();
    mockHooks.create = () => restEngine({ checkHealth: () => gate.promise });
    const p = useAppStore.getState().testConnection();
    await flush();
    useAppStore.getState().setEngineMode('on_device');
    gate.reject(new Error('eski'));
    await p;
    expect(useAppStore.getState().healthCheck.status).toBe('idle');
  });

  it('ikinci test ilkini geçersiz kılar', async () => {
    const { useAppStore } = freshStore();
    useAppStore.getState().setApiBaseUrl('http://srv:1');
    const g1 = deferred<HealthCheckResult>();
    const g2 = deferred<HealthCheckResult>();
    let n = 0;
    mockHooks.create = () => {
      n += 1;
      const g = n === 1 ? g1 : g2;
      return restEngine({ checkHealth: () => g.promise });
    };
    const p1 = useAppStore.getState().testConnection();
    await flush();
    const p2 = useAppStore.getState().testConnection();
    await flush();
    g2.resolve({ ok: false, detailTr: 'ikinci' });
    await p2;
    g1.resolve(healthOk());
    await p1;
    await flush();
    expect(useAppStore.getState().healthCheck).toMatchObject({ status: 'fail', detailTr: 'ikinci' });
  });

  it('getModelInfo geç dönerken ayar değişirse modelInfo uygulanmaz', async () => {
    const { useAppStore } = freshStore();
    useAppStore.getState().setApiBaseUrl('http://srv:1');
    const gate = deferred<ModelInfoResponse>();
    mockHooks.create = () => restEngine({ checkHealth: async () => healthOk(), getModelInfo: () => gate.promise });
    const p = useAppStore.getState().testConnection();
    await flush();
    expect(useAppStore.getState().healthCheck.status).toBe('ok');
    useAppStore.getState().setEngineMode('mock');
    gate.resolve(info());
    await p;
    await flush();
    expect(useAppStore.getState().modelInfo).toBeNull();
    expect(useAppStore.getState().healthCheck.status).toBe('idle');
  });

  it('değişiklik olmazsa sonuç ve modelInfo uygulanır', async () => {
    const { useAppStore } = freshStore();
    useAppStore.getState().setApiBaseUrl('http://srv:1');
    mockHooks.create = () => restEngine({ checkHealth: async () => healthOk(), getModelInfo: async () => info() });
    await useAppStore.getState().testConnection();
    expect(useAppStore.getState().healthCheck).toMatchObject({ status: 'ok', testedUrl: 'http://srv:1' });
    expect(useAppStore.getState().modelInfo?.modelName).toBe('x');
  });
});

describe('useAppStore: hydrate', () => {
  function seed(storage: AsyncStorageMock): void {
    storage.__INTERNAL_MOCK_STORAGE__['tepsi:v1:scenarioId'] = JSON.stringify('unknown_tray');
    storage.__INTERNAL_MOCK_STORAGE__['tepsi:v1:apiBaseUrl'] = JSON.stringify('http://stored:1');
    storage.__INTERNAL_MOCK_STORAGE__['tepsi:v1:thresholds'] = JSON.stringify({ ...DEFAULT_THRESHOLDS, detectionMin: 0.55 });
  }

  it('kayıtlı ayarlar yüklenir, idempotenttir', async () => {
    const { useAppStore, storage } = freshStore();
    seed(storage);
    const p1 = useAppStore.getState().hydrate();
    const p2 = useAppStore.getState().hydrate();
    expect(p1).toBe(p2);
    await p1;
    const s = useAppStore.getState();
    expect(s.hydrated).toBe(true);
    expect(s.scenarioId).toBe('unknown_tray');
    expect(s.apiBaseUrl).toBe('http://stored:1');
    expect(s.thresholds.detectionMin).toBe(0.55);
  });

  it('hidrasyon sırasında yapılan kullanıcı değişikliği ezilmez; dokunulmayan alanlar yüklenir', async () => {
    const { useAppStore, storage } = freshStore();
    seed(storage);
    // Kullanıcı yazımları depoya ulaşmasın: ezilme riski yalnızca store mantığıyla test edilir.
    storage.multiSet.mockResolvedValue(null);
    const gate = deferred<void>();
    const realGet = storage.getItem.getMockImplementation()!;
    storage.getItem.mockImplementation(async (...args: unknown[]) => {
      await gate.promise;
      return realGet(...args);
    });
    const p = useAppStore.getState().hydrate();
    useAppStore.getState().setScenario('ambiguous_tray');
    expect(useAppStore.getState().setApiBaseUrl('http://user:2').ok).toBe(true);
    gate.resolve();
    await p;
    const s = useAppStore.getState();
    expect(s.scenarioId).toBe('ambiguous_tray');
    expect(s.apiBaseUrl).toBe('http://user:2');
    expect(s.thresholds.detectionMin).toBe(0.55);
    expect(s.hydrated).toBe(true);
  });

  it('hidrasyon sırasında biten analizin geçmiş kaydı ezilmez', async () => {
    const { useAppStore, storage } = freshStore();
    const gate = deferred<void>();
    const realGet = storage.getItem.getMockImplementation()!;
    storage.getItem.mockImplementation(async (...args: unknown[]) => {
      await gate.promise;
      return realGet(...args);
    });
    const p = useAppStore.getState().hydrate();
    await useAppStore.getState().startDemoScenario('standard_tray');
    const id = useAppStore.getState().analysis.result!.id;
    gate.resolve();
    await p;
    expect(useAppStore.getState().history.map((h) => h.id)).toEqual([id]);
    expect(useAppStore.getState().analysis.status).toBe('done');
  });

  it('kayıtlı geçmiş yüklenir; clearScanHistory sonrası tekrar gelmez', async () => {
    const first = freshStore();
    await first.useAppStore.getState().startDemoScenario('standard_tray');
    await flush();
    const saved = first.storage.__INTERNAL_MOCK_STORAGE__['tepsi:v1:history'] as string;
    expect(saved).toBeDefined();

    const second = freshStore();
    second.storage.__INTERNAL_MOCK_STORAGE__['tepsi:v1:history'] = saved;
    await second.useAppStore.getState().hydrate();
    expect(second.useAppStore.getState().history).toHaveLength(1);
    expect(second.useAppStore.getState().openHistoryEntry(second.useAppStore.getState().history[0]!.id)).toBe(true);
    expect(second.useAppStore.getState().openHistoryEntry('yok')).toBe(false);

    const third = freshStore();
    third.storage.__INTERNAL_MOCK_STORAGE__['tepsi:v1:history'] = saved;
    const p = third.useAppStore.getState().hydrate();
    await third.useAppStore.getState().clearScanHistory();
    await p;
    expect(third.useAppStore.getState().history).toEqual([]);
  });
});
