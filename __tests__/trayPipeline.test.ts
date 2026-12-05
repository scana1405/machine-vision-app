import { DEFAULT_THRESHOLDS } from '../src/services/decision/DecisionPolicyEngine';
import { InferenceError } from '../src/services/inference/errors';
import { MockInferenceAdapter } from '../src/services/inference/MockInferenceAdapter';
import {
  MOCK_SCENARIO_EXPECTATIONS,
  MOCK_SCENARIO_ORDER,
} from '../src/services/inference/mockScenarios';
import {
  DEMO_TRAY_DIMENSIONS,
  DEMO_TRAY_IMAGE_URI,
  runTrayAnalysis,
  type PipelineDeps,
} from '../src/services/pipeline/TrayAnalysisPipeline';
import type { AnalysisProgress, TrayAnalysisResult } from '../src/types/analysis';
import type {
  InferenceEngine,
  MockScenarioId,
  NormalizedBoundingBox,
  RawTrayInferenceResponse,
} from '../src/types/inference';

interface FakeDeps extends PipelineDeps {
  preprocessImage: jest.Mock;
  cropThumbnail: jest.Mock;
}

function makeDeps(rejectForX?: number): FakeDeps {
  return {
    preprocessImage: jest.fn(async (uri: string) => ({ uri: `${uri}#pre`, width: 800, height: 600 })),
    cropThumbnail: jest.fn(async (_u: string, _w: number, _h: number, bbox: NormalizedBoundingBox) => {
      if (rejectForX !== undefined && bbox.x === rejectForX) throw new Error('crop başarısız');
      return `file://crop_${bbox.x}_${bbox.y}.jpg`;
    }),
  };
}

function run(
  scenarioId: MockScenarioId,
  opts: { uri?: string; deps?: PipelineDeps; signal?: AbortSignal; onProgress?: (p: AnalysisProgress) => void } = {},
): Promise<TrayAnalysisResult> {
  return runTrayAnalysis({
    imageUri: opts.uri ?? 'file://tray.jpg',
    imageWidth: 1000,
    imageHeight: 750,
    engine: new MockInferenceAdapter({ scenarioId, latencyMs: 0 }),
    thresholds: DEFAULT_THRESHOLDS,
    scenarioId,
    deps: opts.deps ?? makeDeps(),
    ...(opts.signal ? { signal: opts.signal } : {}),
    ...(opts.onProgress ? { onProgress: opts.onProgress } : {}),
  });
}

/** Okuma sırası (sol üst -> sağ alt), senaryo yerleşimine göre bağımsız beklenen sıra. */
const EXPECTED_ORDER: Record<MockScenarioId, string[]> = {
  standard_tray: ['reg_1', 'reg_2', 'reg_3', 'reg_4'],
  ambiguous_tray: ['reg_1', 'reg_2', 'reg_3'],
  unknown_tray: ['reg_1', 'reg_2', 'reg_4'],
  source_discrepancy_tray: ['reg_1', 'reg_2', 'reg_3'],
};

describe('Pipeline: 4 senaryo uçtan uca', () => {
  it.each([...MOCK_SCENARIO_ORDER])('%s', async (id) => {
    const result = await run(id);
    const expected = MOCK_SCENARIO_EXPECTATIONS[id];

    const actualStates: Record<string, string> = {};
    for (const r of result.regions) actualStates[r.regionId] = r.state;
    const expectedKept = Object.fromEntries(Object.entries(expected).filter(([, v]) => v !== 'DISCARDED'));
    expect(actualStates).toEqual(expectedKept);

    const discarded = Object.values(expected).filter((v) => v === 'DISCARDED').length;
    expect(result.discardedRegionCount).toBe(discarded);

    expect(result.regions.map((r) => r.displayIndex)).toEqual(result.regions.map((_, i) => i + 1));
    expect(new Set(result.regions.map((r) => r.displayIndex)).size).toBe(result.regions.length);
    expect(result.regions.map((r) => r.regionId)).toEqual(EXPECTED_ORDER[id]);

    const unknownAllergenIds = new Set<string>();
    for (const r of result.regions) {
      if (r.state === 'UNKNOWN' || r.state === 'UNKNOWN_WITH_CATEGORY') {
        expect(r.resolution.allergens).toEqual([]);
        expect(r.resolution.requiresStaffConsultation).toBe(true);
      } else {
        expect(r.resolution.state).toBe(r.state);
      }
    }
    expect(unknownAllergenIds.size).toBe(0);

    // Özet yalnızca CONFIDENT/AMBIGUOUS bölgelerin alerjenlerinden oluşur.
    const contributing = new Set(
      result.regions
        .filter((r) => r.state === 'CONFIDENT' || r.state === 'AMBIGUOUS')
        .flatMap((r) => r.resolution.allergens.map((a) => a.allergen.id)),
    );
    expect(new Set(result.trayAllergenSummary.map((a) => a.allergen.id))).toEqual(contributing);
    const codes = result.trayAllergenSummary.map((a) => a.allergen.tgkCode);
    expect(codes).toEqual([...codes].sort((a, b) => a - b));

    expect(result.scenarioId).toBe(id);
    expect(result.engineId).toBe('mock');
  });

  it('standard_tray: gürültü bölgesi 1 adet elenir', async () => {
    expect((await run('standard_tray')).discardedRegionCount).toBe(1);
  });

  it('unknown_tray: reg_1 upperCategory corba, UNKNOWN bölge alerjensiz, özet katkısız', async () => {
    const result = await run('unknown_tray');
    const reg1 = result.regions.find((r) => r.regionId === 'reg_1')!;
    expect(reg1.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(reg1.upperCategory).toBe('corba');
    expect(reg1.resolution.allergens).toEqual([]);
    const reg2 = result.regions.find((r) => r.regionId === 'reg_2')!;
    expect(reg2.state).toBe('UNKNOWN');
    expect(reg2.upperCategory).toBeNull();
    // Özet yalnızca CONFIDENT reg_4'ten gelir.
    const reg4 = result.regions.find((r) => r.regionId === 'reg_4')!;
    expect(result.trayAllergenSummary.map((a) => a.allergen.id)).toEqual(
      reg4.resolution.allergens.map((a) => a.allergen.id),
    );
  });

  it('ambiguous_tray: AMBIGUOUS bölgeler birleşik alerjen ve personel yönlendirmesi taşır', async () => {
    const result = await run('ambiguous_tray');
    const amb = result.regions.filter((r) => r.state === 'AMBIGUOUS');
    expect(amb).toHaveLength(2);
    for (const r of amb) {
      expect(r.resolution.state).toBe('AMBIGUOUS');
      expect(r.resolution.requiresStaffConsultation).toBe(true);
    }
  });
});

describe('Pipeline: ilerleme bildirimi', () => {
  it('adımlar sıralı çağrılır ve segment/classify/resolve içerir', async () => {
    const events: AnalysisProgress[] = [];
    await run('standard_tray', { onProgress: (p) => events.push(p) });
    const steps = events.map((e) => e.step);
    expect(steps).toEqual(expect.arrayContaining(['segment', 'classify', 'resolve']));
    const indexes = events.map((e) => e.index);
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    expect(new Set(indexes).size).toBe(indexes.length);
    expect(steps.indexOf('segment')).toBeLessThan(steps.indexOf('classify'));
    expect(steps.indexOf('classify')).toBeLessThan(steps.indexOf('resolve'));
    for (const e of events) {
      expect(e.labelTr.length).toBeGreaterThan(0);
      expect(e.total).toBeGreaterThanOrEqual(events.length);
    }
  });
});

describe('Pipeline: demo görseli', () => {
  it('preprocess ve crop çağrılmaz, thumbnailUri undefined', async () => {
    const deps = makeDeps();
    const result = await runTrayAnalysis({
      imageUri: DEMO_TRAY_IMAGE_URI,
      imageWidth: DEMO_TRAY_DIMENSIONS.width,
      imageHeight: DEMO_TRAY_DIMENSIONS.height,
      engine: new MockInferenceAdapter({ scenarioId: 'standard_tray', latencyMs: 0 }),
      thresholds: DEFAULT_THRESHOLDS,
      deps,
    });
    expect(deps.preprocessImage).not.toHaveBeenCalled();
    expect(deps.cropThumbnail).not.toHaveBeenCalled();
    expect(result.regions.length).toBeGreaterThan(0);
    for (const r of result.regions) expect(r.thumbnailUri).toBeUndefined();
    expect(result.imageUri).toBe(DEMO_TRAY_IMAGE_URI);
  });
});

describe('Pipeline: gerçek görsel yolu', () => {
  it('preprocess ve crop çağrılır, thumbnail atanır', async () => {
    const deps = makeDeps();
    const result = await run('standard_tray', { deps });
    expect(deps.preprocessImage).toHaveBeenCalledTimes(1);
    expect(deps.cropThumbnail).toHaveBeenCalledTimes(result.regions.length);
    expect(result.imageWidth).toBe(800);
    expect(result.imageHeight).toBe(600);
    for (const r of result.regions) expect(r.thumbnailUri).toMatch(/^file:\/\/crop_/);
  });

  it('bir crop reject ederse analiz tamamlanır, o bölge thumbnailUri undefined', async () => {
    const deps = makeDeps(0.05); // reg_1 ve reg_3 x=0.05
    const result = await run('standard_tray', { deps });
    expect(result.regions.length).toBe(4);
    for (const r of result.regions) {
      if (r.bbox.x === 0.05) expect(r.thumbnailUri).toBeUndefined();
      else expect(r.thumbnailUri).toBeDefined();
    }
  });
});

describe('Pipeline: iptal', () => {
  it('önceden iptal edilmiş AbortSignal -> InferenceError ABORTED', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const deps = makeDeps();
    await expect(run('standard_tray', { signal: ctrl.signal, deps })).rejects.toMatchObject({ code: 'ABORTED' });
    await expect(run('standard_tray', { signal: ctrl.signal, deps })).rejects.toBeInstanceOf(InferenceError);
    expect(deps.preprocessImage).not.toHaveBeenCalled();
  });
});

describe('Pipeline: alerjen kaynağı', () => {
  it.each([...MOCK_SCENARIO_ORDER])('%s: model kaynaklı allergen alanı yok', async (id) => {
    const engine = new MockInferenceAdapter({ scenarioId: id, latencyMs: 0 });
    const raw = await engine.analyzeTray({ imageUri: 'x', imageWidth: 100, imageHeight: 100 });
    expect(JSON.stringify(raw).toLowerCase()).not.toContain('allergen');
    for (const r of raw.regions) expect(Object.keys(r).some((k) => /allergen/i.test(k))).toBe(false);

    const result = await run(id);
    for (const r of result.regions) {
      const { resolution, ...rest } = r;
      expect(JSON.stringify(rest).toLowerCase()).not.toContain('allergen');
      expect(resolution).toBeDefined();
    }
    const top = { ...result } as Record<string, unknown>;
    delete top.regions;
    delete top.trayAllergenSummary;
    expect(JSON.stringify(top).toLowerCase()).not.toContain('allergen');
  });
});

describe('Pipeline: çelişkili / veritabanı dışı ham yanıt', () => {
  function engineReturning(
    cat: 'corba' | 'tatli' | 'yardimci_yemek',
    dishes: [string, number][],
  ): InferenceEngine {
    const raw: RawTrayInferenceResponse = {
      schemaVersion: '1.0.0',
      modelName: 'test',
      modelVersion: '0',
      inferenceTimeMs: 1,
      imageDimensions: { width: 100, height: 100 },
      regions: [
        {
          regionId: 'reg_1',
          bbox: { x: 0.1, y: 0.1, width: 0.4, height: 0.4 },
          detectionConfidence: 0.95,
          categoryPredictions: [
            { categoryId: cat, confidence: 0.95 },
            { categoryId: 'yan_urun', confidence: 0.02 },
          ],
          dishPredictions: [
            { dishId: dishes[0]![0], confidence: dishes[0]![1] },
            { dishId: dishes[1]![0], confidence: dishes[1]![1] },
            { dishId: 'diger', confidence: 0.01 },
          ],
        },
      ],
    };
    return {
      id: 'mock',
      displayNameTr: 'Test',
      analyzeTray: async () => raw,
      checkHealth: async () => ({ ok: true, detailTr: 'ok' }),
    };
  }

  const runWith = (engine: InferenceEngine): Promise<TrayAnalysisResult> =>
    runTrayAnalysis({
      imageUri: DEMO_TRAY_IMAGE_URI,
      imageWidth: 100,
      imageHeight: 100,
      engine,
      thresholds: DEFAULT_THRESHOLDS,
      deps: makeDeps(),
    });

  it('corba + sutlac (CONFIDENT) -> UNKNOWN_WITH_CATEGORY, alerjen yok, özet boş', async () => {
    const result = await runWith(engineReturning('corba', [['sutlac', 0.9], ['mercimek_corbasi', 0.05]]));
    const r = result.regions[0]!;
    expect(r.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(r.reasonCode).toBe('CATEGORY_DISH_MISMATCH');
    expect(r.upperCategory).toBe('corba');
    expect(r.candidates).toEqual([]);
    expect(r.resolution.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(r.resolution.allergens).toEqual([]);
    expect(r.resolution.requiresStaffConsultation).toBe(true);
    expect(result.trayAllergenSummary).toEqual([]);
  });

  it('DB dışı yemek (CONFIDENT) -> UNKNOWN_WITH_CATEGORY, alerjen yok', async () => {
    const result = await runWith(engineReturning('corba', [['olmayan_corba', 0.9], ['mercimek_corbasi', 0.05]]));
    const r = result.regions[0]!;
    expect(r.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(r.reasonCode).toBe('DISH_NOT_IN_DATABASE');
    expect(r.resolution.allergens).toEqual([]);
    expect(result.trayAllergenSummary).toEqual([]);
  });

  it('AMBIGUOUS içinde farklı kategoride aday -> UNKNOWN_WITH_CATEGORY, alerjen yok', async () => {
    const result = await runWith(engineReturning('yardimci_yemek', [['pirinc_pilavi', 0.48], ['sutlac', 0.44]]));
    const r = result.regions[0]!;
    expect(r.state).toBe('UNKNOWN_WITH_CATEGORY');
    expect(r.reasonCode).toBe('CATEGORY_DISH_MISMATCH');
    expect(r.resolution.allergens).toEqual([]);
    expect(result.trayAllergenSummary).toEqual([]);
  });

  it('ambiguous_tray: AMBIGUOUS bölgede Gluten contributions aday bazlı kesinlik taşır', async () => {
    const result = await run('ambiguous_tray');
    for (const r of result.regions.filter((x) => x.state === 'AMBIGUOUS')) {
      if (r.resolution.state !== 'AMBIGUOUS') throw new Error('beklenmeyen durum');
      for (const w of r.resolution.combinedAllergens) {
        expect(w.contributions.length).toBeGreaterThan(0);
        expect(new Set(w.contributions.map((c) => c.dishNameTr))).toEqual(new Set(w.fromDishNamesTr));
      }
    }
  });
});
