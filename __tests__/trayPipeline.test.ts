import { runTrayAnalysis } from '../src/services/pipeline/TrayAnalysisPipeline';
import type { BackendTrayAnalysisResponse, TrayBackendClient } from '../src/types/inference';
import sampleResponse from '../backend-contract/sample_response.json';

function makeClient(resp: BackendTrayAnalysisResponse): TrayBackendClient {
  return {
    analyzeTray: jest.fn(async () => resp),
    checkHealth: jest.fn(async () => ({ ok: true, detailTr: 'Hazır' })),
    getModelInfo: jest.fn(async () => ({
      modelName: resp.modelName,
      modelVersion: resp.modelVersion,
      supportedCategories: ['corba' as const],
      supportedDishIds: ['mercimek_corbasi'],
    })),
    getCatalog: jest.fn(async () => ({ categories: [], dishes: [], tgkGroups: [] })),
  };
}

describe('TrayAnalysisPipeline (ince istemci)', () => {
  it('ön işleme -> sunucu analizi -> kırpma adımlarını çalıştırır ve bölgeleri sıralar', async () => {
    const steps: string[] = [];
    const deps = {
      preprocessImage: jest.fn(async (uri: string) => ({ uri: `${uri}_prep.jpg`, width: 1280, height: 960 })),
      cropThumbnail: jest.fn(async (_u, _w, _h, bbox) => `file:///crop_${bbox.x}.jpg`),
    };
    const result = await runTrayAnalysis({
      imageUri: 'file:///raw.jpg',
      imageWidth: 4000,
      imageHeight: 3000,
      client: makeClient(sampleResponse as unknown as BackendTrayAnalysisResponse),
      onProgress: (p) => steps.push(p.step),
      deps,
    });

    expect(steps).toEqual(['preprocess', 'analyze', 'crop']);
    expect(result.imageUri).toBe('file:///raw.jpg_prep.jpg');
    expect(result.regions).toHaveLength(2);
    expect(result.regions[0]?.displayIndex).toBe(1);
    expect(result.regions[0]?.thumbnailUri).toBe('file:///crop_0.05.jpg');
    expect(result.regions[1]?.displayIndex).toBe(2);
    expect(result.regions[1]?.resolution.allergens).toEqual([]);
    expect(result.trayAllergenSummary).toHaveLength(1);
  });

  it('iptal edilen sinyalde ABORTED fırlatır', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      runTrayAnalysis({
        imageUri: 'file:///raw.jpg',
        imageWidth: 100,
        imageHeight: 100,
        client: makeClient(sampleResponse as unknown as BackendTrayAnalysisResponse),
        signal: controller.signal,
        deps: {
          preprocessImage: jest.fn(),
          cropThumbnail: jest.fn(),
        },
      }),
    ).rejects.toMatchObject({ code: 'ABORTED' });
  });
});
