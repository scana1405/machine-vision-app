import { InferenceError, isInferenceError, toUserMessageTr } from '../src/services/inference/errors';
import { createInferenceEngine } from '../src/services/inference/InferenceEngineFactory';
import { MockInferenceAdapter } from '../src/services/inference/MockInferenceAdapter';
import { OnDeviceInferenceAdapter } from '../src/services/inference/OnDeviceInferenceAdapter';
import { RestApiInferenceAdapter } from '../src/services/inference/RestApiInferenceAdapter';
import { parseRawTrayInferenceResponse } from '../src/services/inference/schemas';
import type { InferenceRequest, RawTrayInferenceResponse } from '../src/types/inference';

const BASE = 'http://192.168.1.20:8000';
const REQUEST: InferenceRequest = { imageUri: 'file:///tmp/tray.jpg', imageWidth: 1280, imageHeight: 960 };

function validBody(): RawTrayInferenceResponse {
  return {
    schemaVersion: '1.0.0',
    modelName: 'izu-tray-yolo11-hier',
    modelVersion: '1.0.0',
    inferenceTimeMs: 120,
    imageDimensions: { width: 1280, height: 960 },
    regions: [
      {
        regionId: 'reg_1',
        bbox: { x: 0.1, y: 0.1, width: 0.4, height: 0.4 },
        detectionConfidence: 0.9,
        categoryPredictions: [
          { categoryId: 'corba', confidence: 0.95 },
          { categoryId: 'ana_yemek', confidence: 0.03 },
        ],
        dishPredictions: [
          { dishId: 'mercimek_corbasi', confidence: 0.9 },
          { dishId: 'ezogelin_corbasi', confidence: 0.05 },
          { dishId: 'yayla_corbasi', confidence: 0.02 },
        ],
      },
    ],
  };
}

function res(status: number, body: unknown, raw = false): Response {
  const text = raw ? String(body) : body === undefined ? '' : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  } as unknown as Response;
}

type FetchFn = typeof fetch;
const fetchReturning = (response: Response): jest.Mock => jest.fn(async () => response);
const asFetch = (m: jest.Mock): FetchFn => m as unknown as FetchFn;

async function catchError(p: Promise<unknown>): Promise<InferenceError> {
  try {
    await p;
  } catch (e) {
    expect(isInferenceError(e)).toBe(true);
    return e as InferenceError;
  }
  throw new Error('Hata bekleniyordu ama fırlatılmadı');
}

function expectTurkishMessage(e: InferenceError): void {
  expect(e.messageTr.trim().length).toBeGreaterThan(5);
  expect(e.message).toBe(e.messageTr);
  expect(e.messageTr).toMatch(/[A-Za-zÇĞİÖŞÜçğıöşü]/);
}

describe('RestApiInferenceAdapter.analyzeTray', () => {
  it('geçerli yanıtı ayrıştırır; istek POST + FormData(image), Content-Type elle yok, URL temizlenmiş', async () => {
    const fetchMock = fetchReturning(res(200, validBody()));
    const adapter = new RestApiInferenceAdapter({ baseUrl: `${BASE}///`, fetchImpl: asFetch(fetchMock) });
    const out = await adapter.analyzeTray(REQUEST);
    expect(out.regions).toHaveLength(1);
    expect(out.schemaVersion).toBe('1.0.0');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/v1/analyze-tray`);
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).has('image')).toBe(true);
    const headers = (init.headers ?? {}) as Record<string, string>;
    expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('content-type');
    expect(init.signal).toBeDefined();
  });

  const bad: [string, (b: Record<string, any>) => void][] = [
    ['bbox x 1.5', (b) => { b.regions[0].bbox.x = 1.5; }],
    ['bbox width 0', (b) => { b.regions[0].bbox.width = 0; }],
    ['bbox x+width > 1', (b) => { b.regions[0].bbox.x = 0.8; b.regions[0].bbox.width = 0.4; }],
    ["schemaVersion '2.0.0'", (b) => { b.schemaVersion = '2.0.0'; }],
    ['confidence 1.2', (b) => { b.regions[0].detectionConfidence = 1.2; }],
    ['eksik dishPredictions', (b) => { delete b.regions[0].dishPredictions; }],
    ['region içinde allergens alanı', (b) => { b.regions[0].allergens = ['gluten']; }],
  ];
  it.each(bad)('%s -> SCHEMA_MISMATCH', async (_name, mutate) => {
    const body = validBody() as unknown as Record<string, any>;
    mutate(body);
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(200, body))) });
    const e = await catchError(adapter.analyzeTray(REQUEST));
    expect(e.code).toBe('SCHEMA_MISMATCH');
    expectTurkishMessage(e);
  });

  it('parseRawTrayInferenceResponse geçerli gövdeyi kabul eder, bozuğu reddeder', () => {
    expect(parseRawTrayInferenceResponse(validBody()).modelName).toBe('izu-tray-yolo11-hier');
    expect(() => parseRawTrayInferenceResponse({})).toThrow(InferenceError);
  });

  it('bozuk JSON -> INVALID_JSON', async () => {
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(200, '{bozuk', true))) });
    const e = await catchError(adapter.analyzeTray(REQUEST));
    expect(e.code).toBe('INVALID_JSON');
    expectTurkishMessage(e);
  });

  it('boş 200 gövde -> INVALID_JSON', async () => {
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(200, undefined))) });
    expect((await catchError(adapter.analyzeTray(REQUEST))).code).toBe('INVALID_JSON');
  });

  it('HTTP 500 + §5.3 gövdesi -> o kod ve Türkçe mesaj', async () => {
    const body = { error: { code: 'MODEL_NOT_READY', message: 'Model henüz yüklenmedi, lütfen bekleyin.' } };
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(500, body))) });
    const e = await catchError(adapter.analyzeTray(REQUEST));
    expect(e.code).toBe('MODEL_NOT_READY');
    expect(e.messageTr).toBe('Model henüz yüklenmedi, lütfen bekleyin.');
    expect(e.httpStatus).toBe(500);
  });

  it('gövdesiz 503 -> HTTP + httpStatus', async () => {
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(503, undefined))) });
    const e = await catchError(adapter.analyzeTray(REQUEST));
    expect(e.code).toBe('HTTP');
    expect(e.httpStatus).toBe(503);
    expectTurkishMessage(e);
  });

  it('HTML gövdeli 502 -> HTTP', async () => {
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(502, '<html>Bad Gateway</html>', true))) });
    const e = await catchError(adapter.analyzeTray(REQUEST));
    expect(e.code).toBe('HTTP');
    expect(e.httpStatus).toBe(502);
  });

  it('fetch reject -> NETWORK', async () => {
    const fetchMock = jest.fn(async () => { throw new TypeError('Network request failed'); });
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchMock) });
    const e = await catchError(adapter.analyzeTray(REQUEST));
    expect(e.code).toBe('NETWORK');
    expectTurkishMessage(e);
  });

  it('dış AbortSignal iptali -> ABORTED', async () => {
    const fetchMock = jest.fn((_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      }),
    );
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchMock), timeoutMs: 5000 });
    const ac = new AbortController();
    const p = adapter.analyzeTray({ ...REQUEST, signal: ac.signal });
    setTimeout(() => ac.abort(), 10);
    const e = await catchError(p);
    expect(e.code).toBe('ABORTED');
    expectTurkishMessage(e);
  });

  it('önceden iptal edilmiş sinyal -> ABORTED, fetch çağrılmaz', async () => {
    const fetchMock = fetchReturning(res(200, validBody()));
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchMock) });
    const ac = new AbortController();
    ac.abort();
    const e = await catchError(adapter.analyzeTray({ ...REQUEST, signal: ac.signal }));
    expect(e.code).toBe('ABORTED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('zaman aşımı -> TIMEOUT', async () => {
    const fetchMock = jest.fn((_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      }),
    );
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchMock), timeoutMs: 30 });
    const e = await catchError(adapter.analyzeTray(REQUEST));
    expect(e.code).toBe('TIMEOUT');
    expectTurkishMessage(e);
  });
});

describe('RestApiInferenceAdapter.checkHealth / getModelInfo', () => {
  const health = (over: Record<string, unknown> = {}) => ({
    status: 'ok', modelLoaded: true, modelName: 'izu-tray-yolo11-hier', modelVersion: '1.0.0', schemaVersion: '1.0.0', ...over,
  });

  it('başarılı -> ok true, modelInfo', async () => {
    const fetchMock = fetchReturning(res(200, health()));
    const adapter = new RestApiInferenceAdapter({ baseUrl: `${BASE}/`, fetchImpl: asFetch(fetchMock) });
    const r = await adapter.checkHealth();
    expect(r.ok).toBe(true);
    expect(r.modelInfo).toContain('izu-tray-yolo11-hier');
    expect(r.detailTr.length).toBeGreaterThan(0);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/v1/health`);
    expect(init.method).toBe('GET');
  });

  it('modelLoaded false -> ok false', async () => {
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(200, health({ modelLoaded: false })))) });
    const r = await adapter.checkHealth();
    expect(r.ok).toBe(false);
    expect(r.detailTr.length).toBeGreaterThan(0);
  });

  it("status 'degraded' + modelLoaded true -> ok false", async () => {
    const adapter = new RestApiInferenceAdapter({
      baseUrl: BASE,
      fetchImpl: asFetch(fetchReturning(res(200, health({ status: 'degraded', modelLoaded: true })))),
    });
    const r = await adapter.checkHealth();
    expect(r.ok).toBe(false);
    expect(r.modelInfo).toBeUndefined();
    expect(r.detailTr).toContain('degraded');
  });

  it('uyumsuz schemaVersion -> ok false', async () => {
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(200, health({ schemaVersion: '2.0.0' })))) });
    expect((await adapter.checkHealth()).ok).toBe(false);
  });

  it('ağ hatası -> ok false, throw etmez', async () => {
    const fetchMock = jest.fn(async () => { throw new TypeError('Network request failed'); });
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchMock) });
    const r = await adapter.checkHealth();
    expect(r.ok).toBe(false);
    expect(r.detailTr.length).toBeGreaterThan(5);
  });

  it('HTTP 500 -> ok false, throw etmez', async () => {
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(500, undefined))) });
    expect((await adapter.checkHealth()).ok).toBe(false);
  });

  it('getModelInfo geçerli yanıtı ayrıştırır', async () => {
    const info = {
      modelName: 'izu-tray-yolo11-hier',
      modelVersion: '1.0.0',
      supportedCategories: ['corba', 'ana_yemek', 'yardimci_yemek', 'tatli', 'yan_urun'],
      supportedDishIds: ['mercimek_corbasi', 'sutlac'],
      recommendedThresholds: {
        detectionMin: 0.45, categoryMin: 0.65, dishConfidentMin: 0.72,
        ambiguityMinTop1: 0.38, ambiguityMinTop2: 0.25, ambiguityMaxMargin: 0.15,
      },
    };
    const fetchMock = fetchReturning(res(200, info));
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchMock) });
    const out = await adapter.getModelInfo();
    expect(out.supportedCategories).toHaveLength(5);
    expect(out.recommendedThresholds.categoryMin).toBe(0.65);
    expect((fetchMock.mock.calls[0] as [string])[0]).toBe(`${BASE}/v1/model-info`);
  });

  it('getModelInfo bozuk yanıt -> SCHEMA_MISMATCH', async () => {
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(200, { modelName: 'x' }))) });
    expect((await catchError(adapter.getModelInfo())).code).toBe('SCHEMA_MISMATCH');
  });
});

describe('MockInferenceAdapter', () => {
  it('normal çağrıda imageDimensions request değerlerinden gelir', async () => {
    const adapter = new MockInferenceAdapter({ scenarioId: 'standard_tray', latencyMs: 0 });
    const out = await adapter.analyzeTray({ imageUri: 'x', imageWidth: 800, imageHeight: 600 });
    expect(out.imageDimensions).toEqual({ width: 800, height: 600 });
    expect(out.regions.length).toBeGreaterThan(0);
    expect(adapter.id).toBe('mock');
  });

  it('senaryo değiştirilebilir', async () => {
    const adapter = new MockInferenceAdapter({ scenarioId: 'standard_tray', latencyMs: 0 });
    adapter.setScenario('unknown_tray');
    expect(adapter.getScenario()).toBe('unknown_tray');
    const out = await adapter.analyzeTray(REQUEST);
    expect(out.modelName).toBe('mock-unknown-v1');
  });

  it('bekleme sırasında abort -> ABORTED', async () => {
    const adapter = new MockInferenceAdapter({ scenarioId: 'standard_tray', latencyMs: 2000 });
    const ac = new AbortController();
    const p = adapter.analyzeTray({ ...REQUEST, signal: ac.signal });
    setTimeout(() => ac.abort(), 10);
    const e = await catchError(p);
    expect(e.code).toBe('ABORTED');
    expectTurkishMessage(e);
  });

  it('önceden iptal edilmiş sinyal -> ABORTED', async () => {
    const adapter = new MockInferenceAdapter({ scenarioId: 'standard_tray', latencyMs: 0 });
    const ac = new AbortController();
    ac.abort();
    expect((await catchError(adapter.analyzeTray({ ...REQUEST, signal: ac.signal }))).code).toBe('ABORTED');
  });

  it('checkHealth ok', async () => {
    const adapter = new MockInferenceAdapter({ scenarioId: 'standard_tray', latencyMs: 0 });
    expect((await adapter.checkHealth()).ok).toBe(true);
  });
});

describe('OnDeviceInferenceAdapter ve fabrika', () => {
  it('analyzeTray -> ENGINE_UNAVAILABLE', async () => {
    const e = await catchError(new OnDeviceInferenceAdapter().analyzeTray(REQUEST));
    expect(e.code).toBe('ENGINE_UNAVAILABLE');
    expectTurkishMessage(e);
  });

  it('checkHealth ok false', async () => {
    expect((await new OnDeviceInferenceAdapter().checkHealth()).ok).toBe(false);
  });

  it('createInferenceEngine mod başına doğru motoru üretir', () => {
    expect(createInferenceEngine({ mode: 'mock' }).id).toBe('mock');
    expect(createInferenceEngine({ mode: 'on_device' }).id).toBe('on_device');
    expect(createInferenceEngine({ mode: 'rest_api', apiBaseUrl: BASE }).id).toBe('rest_api');
  });

  it.each([[undefined], ['   ']])("createInferenceEngine('rest_api', baseUrl=%p) hata fırlatır", (url) => {
    let caught: unknown;
    try {
      createInferenceEngine(url === undefined ? { mode: 'rest_api' } : { mode: 'rest_api', apiBaseUrl: url });
    } catch (e) {
      caught = e;
    }
    expect(isInferenceError(caught)).toBe(true);
    expect((caught as InferenceError).code).toBe('ENGINE_UNAVAILABLE');
    expectTurkishMessage(caught as InferenceError);
  });
});

describe('toUserMessageTr', () => {
  it('InferenceError mesajını döner, bilinmeyen hatada genel Türkçe mesaj', () => {
    expect(toUserMessageTr(new InferenceError('NETWORK', 'Ağ hatası oluştu.'))).toBe('Ağ hatası oluştu.');
    expect(toUserMessageTr(new Error('x'))).toMatch(/hata/i);
  });
});

describe('schemas: alerjen anahtarı yasağı (herhangi derinlik)', () => {
  type Body = Record<string, any>;
  const cases: [string, (b: Body) => void][] = [
    ['kök Alerjenler', (b) => { b.Alerjenler = ['gluten']; }],
    ['kök allergens', (b) => { b.allergens = []; }],
    ['region allergens', (b) => { b.regions[0].allergens = ['gluten']; }],
    ['dishPredictions[0].allergenIds', (b) => { b.regions[0].dishPredictions[0].allergenIds = ['milk']; }],
    ['bbox.alerjen', (b) => { b.regions[0].bbox.alerjen = 'x'; }],
    ['categoryPredictions[1].AllergenHint', (b) => { b.regions[0].categoryPredictions[1].AllergenHint = 1; }],
    ['imageDimensions.alerjenSayisi', (b) => { b.imageDimensions.alerjenSayisi = 0; }],
  ];
  it.each(cases)('%s -> SCHEMA_MISMATCH', (_n, mutate) => {
    const body = validBody() as unknown as Body;
    mutate(body);
    let err: unknown;
    try {
      parseRawTrayInferenceResponse(body);
    } catch (e) {
      err = e;
    }
    expect(isInferenceError(err)).toBe(true);
    expect((err as InferenceError).code).toBe('SCHEMA_MISMATCH');
    expectTurkishMessage(err as InferenceError);
  });

  it('adapter üzerinden de reddedilir (HTTP 200 + kök alerjen alanı)', async () => {
    const body = validBody() as unknown as Body;
    body.Alerjenler = ['gluten'];
    const adapter = new RestApiInferenceAdapter({ baseUrl: BASE, fetchImpl: asFetch(fetchReturning(res(200, body))) });
    expect((await catchError(adapter.analyzeTray(REQUEST))).code).toBe('SCHEMA_MISMATCH');
  });
});

describe('schemas: bilinmeyen anahtarlar ve tekrarlar', () => {
  type Body = Record<string, any>;

  it('bilinmeyen kök ve bölge anahtarı (foo) ayrıştırma çıktısında YOK', () => {
    const body = validBody() as unknown as Body;
    body.foo = 1;
    body.regions[0].foo = 'x';
    const out = parseRawTrayInferenceResponse(body) as unknown as Body;
    expect('foo' in out).toBe(false);
    expect('foo' in out.regions[0]).toBe(false);
    expect(Object.keys(out).sort()).toEqual(
      ['imageDimensions', 'inferenceTimeMs', 'modelName', 'modelVersion', 'regions', 'schemaVersion'],
    );
  });

  it('tekrar eden dishId (aynı bölge) -> SCHEMA_MISMATCH', () => {
    const body = validBody() as unknown as Body;
    body.regions[0].dishPredictions[1].dishId = 'mercimek_corbasi';
    expect(() => parseRawTrayInferenceResponse(body)).toThrow(InferenceError);
    try {
      parseRawTrayInferenceResponse(body);
    } catch (e) {
      expect((e as InferenceError).code).toBe('SCHEMA_MISMATCH');
    }
  });

  it('tekrar eden categoryId (aynı bölge) -> SCHEMA_MISMATCH', () => {
    const body = validBody() as unknown as Body;
    body.regions[0].categoryPredictions[1].categoryId = 'corba';
    expect(() => parseRawTrayInferenceResponse(body)).toThrow(InferenceError);
  });

  it('tekrar eden regionId -> SCHEMA_MISMATCH', () => {
    const body = validBody() as unknown as Body;
    body.regions.push(structuredClone(body.regions[0]));
    expect(() => parseRawTrayInferenceResponse(body)).toThrow(InferenceError);
  });
});
