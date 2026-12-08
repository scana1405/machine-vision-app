import { RestApiInferenceAdapter } from '../src/services/inference/RestApiInferenceAdapter';
import { isInferenceError } from '../src/services/inference/errors';
import sampleResponse from '../backend-contract/sample_response.json';

const REQUEST = { imageUri: 'file:///tray.jpg', imageWidth: 1280, imageHeight: 960 };

function mockFetch(status: number, body: unknown): typeof fetch {
  return jest.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  })) as unknown as typeof fetch;
}

describe('RestApiInferenceAdapter (v2.0.0 sunucu tabanlı)', () => {
  it('POST /v1/analyze-tray başarılı yanıtı doğrular ve döner', async () => {
    const fetchImpl = mockFetch(200, sampleResponse);
    const adapter = new RestApiInferenceAdapter({ baseUrl: 'http://192.168.1.20:8000/', fetchImpl });

    const res = await adapter.analyzeTray(REQUEST);
    expect(res.schemaVersion).toBe('2.0.0');
    expect(res.regions).toHaveLength(2);
    expect(res.regions[0]?.state).toBe('CONFIDENT');
    expect(res.regions[1]?.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://192.168.1.20:8000/v1/analyze-tray',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('UNKNOWN bölgesinde alerjen dönen yanıtı Zod reddeder', async () => {
    const bad = structuredClone(sampleResponse) as Record<string, unknown>;
    const regions = bad.regions as Record<string, unknown>[];
    const unk = regions[1] as { resolution: { allergens: unknown[] } };
    unk.resolution.allergens = [sampleResponse.trayAllergenSummary[0]];

    const adapter = new RestApiInferenceAdapter({
      baseUrl: 'http://192.168.1.20:8000',
      fetchImpl: mockFetch(200, bad),
    });

    await expect(adapter.analyzeTray(REQUEST)).rejects.toMatchObject({ code: 'SCHEMA_MISMATCH' });
  });

  it('GET /v1/health 1.0.0 ve 2.0.0 hazır modelde ok döner', async () => {
    const adapter = new RestApiInferenceAdapter({
      baseUrl: 'http://192.168.1.20:8000',
      fetchImpl: mockFetch(200, {
        status: 'ok',
        modelLoaded: true,
        modelName: 'izu-yolo',
        modelVersion: '1.0.0',
        schemaVersion: '1.0.0',
      }),
    });
    const res = await adapter.checkHealth();
    expect(res.ok).toBe(true);
    expect(res.modelInfo).toBe('izu-yolo v1.0.0');
  });

  it('GET /v1/health uyumsuz sözleşme sürümünde ok=false döner', async () => {
    const adapter = new RestApiInferenceAdapter({
      baseUrl: 'http://192.168.1.20:8000',
      fetchImpl: mockFetch(200, {
        status: 'ok',
        modelLoaded: true,
        modelName: 'izu-yolo',
        modelVersion: '1.0.0',
        schemaVersion: '0.1.0',
      }),
    });
    const res = await adapter.checkHealth();
    expect(res.ok).toBe(false);
    expect(res.detailTr).toContain('1.0.0');
  });

  it('GET /v1/dishes nesne ve doğrudan dizi yanıtlarını kabul eder', async () => {
    const fetchObj = mockFetch(200, {
      categories: [{ id: 'corba', nameTr: 'Çorba', eyebrowTr: 'ÇORBA' }],
      dishes: [],
      tgkGroups: [],
    });
    const adapterObj = new RestApiInferenceAdapter({
      baseUrl: 'http://192.168.1.20:8000',
      fetchImpl: fetchObj,
    });
    const catalog = await adapterObj.getCatalog();
    expect(catalog.categories).toHaveLength(1);
    expect(catalog.dishes).toEqual([]);
    expect(fetchObj).toHaveBeenCalledWith(
      'http://192.168.1.20:8000/v1/dishes',
      expect.objectContaining({ method: 'GET' }),
    );

    const adapterArr = new RestApiInferenceAdapter({
      baseUrl: 'http://192.168.1.20:8000',
      fetchImpl: mockFetch(200, [
        {
          id: 'mercimek_corbasi',
          nameTr: 'Mercimek Çorbası',
          categoryId: 'corba',
          shortDescriptionTr: 'Çorba',
        },
      ]),
    });
    const fromArray = await adapterArr.getCatalog();
    expect(fromArray.dishes).toHaveLength(1);
    expect(fromArray.dishes[0]?.id).toBe('mercimek_corbasi');
  });

  it('sunucu hata gövdesini (MODEL_NOT_READY) InferenceError olarak çevirir', async () => {
    const adapter = new RestApiInferenceAdapter({
      baseUrl: 'http://192.168.1.20:8000',
      fetchImpl: mockFetch(503, { error: { code: 'MODEL_NOT_READY', message: 'Model henüz yüklenmedi.' } }),
    });
    try {
      await adapter.analyzeTray(REQUEST);
      fail('Hata bekleniyordu');
    } catch (err) {
      expect(isInferenceError(err)).toBe(true);
      if (isInferenceError(err)) {
        expect(err.code).toBe('MODEL_NOT_READY');
        expect(err.httpStatus).toBe(503);
      }
    }
  });
});
