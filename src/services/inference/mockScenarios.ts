import type { DecisionState } from '../../types/decision';
import type {
  CategoryPrediction,
  DishPrediction,
  MockScenarioId,
  NormalizedBoundingBox,
  RawDetectedRegion,
  RawTrayInferenceResponse,
} from '../../types/inference';
import { evaluateTray, DEFAULT_THRESHOLDS } from '../decision/DecisionPolicyEngine';
import { parseRawTrayInferenceResponse } from './schemas';

/**
 * Demo tepsi yerleşimi (normalize [0,1] koordinatlar; sol üst köşe orijin, y aşağı artar).
 * Faz 4'teki demo tepsi görselinin çizimi bu kutularla hizalanmalıdır.
 *
 * - soup    (reg_1): sol üst çorba kâsesi        x 0.05–0.45, y 0.06–0.48
 * - main    (reg_2): sağ üst ana yemek bölmesi    x 0.52–0.95, y 0.06–0.48
 * - side    (reg_3): sol alt yardımcı yemek/pilav x 0.05–0.48, y 0.54–0.94
 * - dessert (reg_4): sağ alt tatlı kasesi         x 0.56–0.90, y 0.56–0.90
 * - crumb   (reg_5): çorba ile ana yemek arasındaki küçük kırıntı/artık bölgesi,
 *                    x 0.46–0.52, y 0.49–0.535 (gürültü filtresi demosu)
 */
export const DEMO_TRAY_LAYOUT = {
  soup: { regionId: 'reg_1', bbox: { x: 0.05, y: 0.06, width: 0.4, height: 0.42 } },
  main: { regionId: 'reg_2', bbox: { x: 0.52, y: 0.06, width: 0.43, height: 0.42 } },
  side: { regionId: 'reg_3', bbox: { x: 0.05, y: 0.54, width: 0.43, height: 0.4 } },
  dessert: { regionId: 'reg_4', bbox: { x: 0.56, y: 0.56, width: 0.34, height: 0.34 } },
  crumb: { regionId: 'reg_5', bbox: { x: 0.46, y: 0.49, width: 0.06, height: 0.045 } },
} as const satisfies Record<string, { regionId: string; bbox: NormalizedBoundingBox }>;

type Slot = keyof typeof DEMO_TRAY_LAYOUT;

export type MockScenarioResponse = Omit<RawTrayInferenceResponse, 'imageDimensions' | 'inferenceTimeMs'>;

export interface MockScenario {
  id: MockScenarioId;
  titleTr: string;
  descriptionTr: string;
  response: MockScenarioResponse;
}

function region(
  slot: Slot,
  detectionConfidence: number,
  categories: [CategoryPrediction['categoryId'], number][],
  dishes: [string, number][],
): RawDetectedRegion {
  const layout = DEMO_TRAY_LAYOUT[slot];
  const cp: CategoryPrediction[] = categories.map(([categoryId, confidence]) => ({ categoryId, confidence }));
  const dp: DishPrediction[] = dishes.map(([dishId, confidence]) => ({ dishId, confidence }));
  return {
    regionId: layout.regionId,
    bbox: { ...layout.bbox },
    detectionConfidence,
    categoryPredictions: cp,
    dishPredictions: dp,
  };
}

function response(modelName: string, regions: RawDetectedRegion[]): MockScenarioResponse {
  return { schemaVersion: '1.0.0', modelName, modelVersion: '1.0.0-demo', regions };
}

export const MOCK_SCENARIOS: Record<MockScenarioId, MockScenario> = {
  standard_tray: {
    id: 'standard_tray',
    titleTr: 'Standart Tepsi',
    descriptionTr: 'Dört yemek de yüksek güvenle tanınır; küçük bir kırıntı bölgesi gürültü olarak elenir.',
    response: response('mock-standard-v1', [
      region('soup', 0.93, [['corba', 0.97], ['ana_yemek', 0.02]], [
        ['mercimek_corbasi', 0.96], ['ezogelin_corbasi', 0.025], ['yayla_corbasi', 0.01],
      ]),
      region('main', 0.92, [['ana_yemek', 0.95], ['yardimci_yemek', 0.03]], [
        ['etli_nohut', 0.94], ['kuru_fasulye', 0.035], ['tavuk_sote', 0.015],
      ]),
      region('side', 0.95, [['yardimci_yemek', 0.98], ['ana_yemek', 0.01]], [
        ['bulgur_pilavi', 0.97], ['pirinc_pilavi', 0.015], ['sehriyeli_pilav', 0.01],
      ]),
      region('dessert', 0.96, [['tatli', 0.99], ['yan_urun', 0.005]], [
        ['sutlac', 0.98], ['kazandibi', 0.012], ['baklava', 0.004],
      ]),
      region('crumb', 0.22, [['yan_urun', 0.4], ['tatli', 0.3]], [
        ['baklava', 0.3], ['kazandibi', 0.25], ['sutlac', 0.2],
      ]),
    ]),
  },
  ambiguous_tray: {
    id: 'ambiguous_tray',
    titleTr: 'Kararsız / Benzer',
    descriptionTr: 'Görsel olarak benzer iki çift (pilav ve çorba) kararsız kalır; ana yemek kesindir.',
    response: response('mock-ambiguous-v1', [
      region('soup', 0.9, [['corba', 0.9], ['ana_yemek', 0.06]], [
        ['mercimek_corbasi', 0.51], ['ezogelin_corbasi', 0.43], ['yayla_corbasi', 0.04],
      ]),
      region('main', 0.92, [['ana_yemek', 0.94], ['yardimci_yemek', 0.04]], [
        ['etli_nohut', 0.91], ['kuru_fasulye', 0.05], ['tavuk_sote', 0.02],
      ]),
      region('side', 0.88, [['yardimci_yemek', 0.88], ['ana_yemek', 0.06]], [
        ['pirinc_pilavi', 0.48], ['sehriyeli_pilav', 0.44], ['bulgur_pilavi', 0.05],
      ]),
    ]),
  },
  unknown_tray: {
    id: 'unknown_tray',
    titleTr: 'Tanınmayan Yemek',
    descriptionTr: 'Çorba kategorisi bilinir ama yemek tanınamaz; bir bölgede kategori bile belirlenemez.',
    response: response('mock-unknown-v1', [
      region('soup', 0.91, [['corba', 0.89], ['yan_urun', 0.05]], [
        ['diger', 0.78], ['mercimek_corbasi', 0.09], ['ezogelin_corbasi', 0.06], ['yayla_corbasi', 0.03],
      ]),
      region('main', 0.8, [['ana_yemek', 0.52], ['yan_urun', 0.3], ['yardimci_yemek', 0.1]], [
        ['tavuk_sote', 0.3], ['kuru_fasulye', 0.25], ['etli_nohut', 0.2], ['diger', 0.15],
      ]),
      region('dessert', 0.95, [['tatli', 0.97], ['yan_urun', 0.02]], [
        ['sutlac', 0.95], ['kazandibi', 0.03], ['baklava', 0.01],
      ]),
    ]),
  },
  source_discrepancy_tray: {
    id: 'source_discrepancy_tray',
    titleTr: 'Tarif Farklılığı',
    descriptionTr: 'Kesin tanınan yemekler, kaynaklar arasında alerjen farkı taşıyan tarifler içerir.',
    response: response('mock-discrepancy-v1', [
      region('soup', 0.93, [['corba', 0.96], ['ana_yemek', 0.02]], [
        ['mercimek_corbasi', 0.93], ['ezogelin_corbasi', 0.04], ['yayla_corbasi', 0.02],
      ]),
      region('main', 0.92, [['ana_yemek', 0.95], ['yardimci_yemek', 0.03]], [
        ['tavuk_sote', 0.91], ['etli_nohut', 0.05], ['kuru_fasulye', 0.02],
      ]),
      region('side', 0.94, [['yardimci_yemek', 0.96], ['ana_yemek', 0.02]], [
        ['pirinc_pilavi', 0.92], ['sehriyeli_pilav', 0.05], ['bulgur_pilavi', 0.02],
      ]),
    ]),
  },
};

export const MOCK_SCENARIO_ORDER: readonly MockScenarioId[] = [
  'standard_tray',
  'ambiguous_tray',
  'unknown_tray',
  'source_discrepancy_tray',
] as const;

/** DEFAULT_THRESHOLDS ile beklenen karar durumları (regionId -> durum veya elenme). */
export const MOCK_SCENARIO_EXPECTATIONS: Record<MockScenarioId, Record<string, DecisionState | 'DISCARDED'>> = {
  standard_tray: {
    reg_1: 'CONFIDENT',
    reg_2: 'CONFIDENT',
    reg_3: 'CONFIDENT',
    reg_4: 'CONFIDENT',
    reg_5: 'DISCARDED',
  },
  ambiguous_tray: { reg_1: 'AMBIGUOUS', reg_2: 'CONFIDENT', reg_3: 'AMBIGUOUS' },
  unknown_tray: { reg_1: 'UNKNOWN_WITH_CATEGORY', reg_2: 'UNKNOWN', reg_4: 'CONFIDENT' },
  source_discrepancy_tray: { reg_1: 'CONFIDENT', reg_2: 'CONFIDENT', reg_3: 'CONFIDENT' },
};

/**
 * Tüm senaryoları şemaya karşı doğrular ve beklenen karar durumlarıyla karşılaştırır.
 * Hata varsa Error fırlatır.
 */
export function assertMockScenariosValid(): void {
  for (const id of MOCK_SCENARIO_ORDER) {
    const scenario = MOCK_SCENARIOS[id];
    const full: RawTrayInferenceResponse = {
      ...scenario.response,
      inferenceTimeMs: 0,
      imageDimensions: { width: 1280, height: 960 },
    };
    parseRawTrayInferenceResponse(full);
    const evaluation = evaluateTray(full, DEFAULT_THRESHOLDS);
    const actual: Record<string, DecisionState | 'DISCARDED'> = {};
    for (const r of evaluation.regions) actual[r.regionId] = r.state;
    for (const rid of evaluation.discardedRegionIds) actual[rid] = 'DISCARDED';
    const expected = MOCK_SCENARIO_EXPECTATIONS[id];
    const keys = new Set([...Object.keys(actual), ...Object.keys(expected)]);
    for (const k of keys) {
      if (actual[k] !== expected[k]) {
        throw new Error(`Mock senaryo "${id}" bölge ${k}: beklenen ${String(expected[k])}, bulunan ${String(actual[k])}`);
      }
    }
  }
}
