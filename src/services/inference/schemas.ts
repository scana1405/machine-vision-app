import { z } from 'zod';
import type { BackendCatalogResponse, CatalogDishItem, CatalogTgkGroupItem } from '../../types/database';
import type {
  ApiErrorResponse,
  BackendTrayAnalysisResponse,
  HealthResponse,
  ModelInfoResponse,
} from '../../types/inference';
import { InferenceError } from './errors';

const EPS = 1e-6;
const score = z.number().min(0).max(1);

const bboxSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().gt(0).max(1),
    height: z.number().gt(0).max(1),
  })
  .superRefine((b, ctx) => {
    if (b.x + b.width > 1 + EPS) {
      ctx.addIssue({ code: 'custom', message: 'bbox x + width değeri 1 değerini aşıyor', path: ['width'] });
    }
    if (b.y + b.height > 1 + EPS) {
      ctx.addIssue({ code: 'custom', message: 'bbox y + height değeri 1 değerini aşıyor', path: ['height'] });
    }
  });

const categoryIdSchema = z.enum(['corba', 'ana_yemek', 'yardimci_yemek', 'tatli', 'yan_urun']);

const allergenIdSchema = z.enum([
  'gluten',
  'crustaceans',
  'eggs',
  'fish',
  'peanuts',
  'soybeans',
  'milk',
  'tree_nuts',
  'celery',
  'mustard',
  'sesame',
  'sulphites',
  'lupin',
  'molluscs',
]);

const allergenGroupSchema = z.object({
  id: allergenIdSchema,
  tgkCode: z.number().int().min(1).max(14),
  nameTr: z.string().min(1),
  shortNameTr: z.string().min(1),
  descriptionTr: z.string(),
  iconName: z.string().min(1),
});

const resolvedDishIngredientSchema = z.object({
  ingredientId: z.string().min(1),
  nameTr: z.string().min(1),
  isOptionalOrSourceVariant: z.boolean().default(false),
  variantNoteTr: z.string().nullable().optional().transform((v) => v ?? undefined),
  hasAllergen: z.boolean().optional(),
  allergenShortNamesTr: z.array(z.string()).optional(),
});

const recipeSourceSchema = z.object({
  sourceName: z.string().min(1),
  url: z.string().min(1),
  accessedAt: z.string().min(1),
  notableDifferencesTr: z.string().nullable().optional().transform((v) => v ?? undefined),
});

const certaintySchema = z.enum(['standard', 'source_variant']);

const allergenContributionSchema = z.object({
  dishId: z.string().min(1),
  dishNameTr: z.string().min(1),
  certaintyType: certaintySchema,
  triggerIngredientsTr: z.array(z.string()),
  discrepancyNoteTr: z.string().nullable().optional().transform((v) => v ?? undefined),
});

const resolvedAllergenWarningSchema = z.object({
  allergen: allergenGroupSchema,
  certaintyType: certaintySchema,
  triggerIngredientsTr: z.array(z.string()),
  fromDishNamesTr: z.array(z.string()),
  discrepancyNoteTr: z.string().nullable().optional().transform((v) => v ?? undefined),
  contributions: z.array(allergenContributionSchema),
});

const resolvedDishReportSchema = z.object({
  dishId: z.string().min(1),
  dishNameTr: z.string().min(1),
  categoryId: categoryIdSchema,
  confidence: score,
  shortDescriptionTr: z.string().nullable().optional().transform((v) => v ?? undefined),
  ingredients: z.array(resolvedDishIngredientSchema).default([]),
  sources: z.array(recipeSourceSchema).default([]),
  visuallySimilarDishNamesTr: z.array(z.string()).optional(),
  allergens: z.array(resolvedAllergenWarningSchema),
  hasSourceDiscrepancy: z.boolean(),
  sourceDiscrepancySummaryTr: z.string().nullable().optional().transform((v) => v ?? undefined),
});

const confidentResolutionSchema = z.object({
  state: z.literal('CONFIDENT'),
  dish: resolvedDishReportSchema,
  allergens: z.array(resolvedAllergenWarningSchema),
  requiresStaffConsultation: z.literal(false),
});

const ambiguousResolutionSchema = z.object({
  state: z.literal('AMBIGUOUS'),
  candidates: z.tuple([resolvedDishReportSchema, resolvedDishReportSchema]),
  combinedAllergens: z.array(resolvedAllergenWarningSchema),
  allergens: z.array(resolvedAllergenWarningSchema),
  requiresStaffConsultation: z.literal(true),
});

const unknownResolutionSchema = z.object({
  state: z.enum(['UNKNOWN_WITH_CATEGORY', 'UNKNOWN']),
  upperCategory: categoryIdSchema.nullable(),
  allergens: z.tuple([]),
  requiresStaffConsultation: z.literal(true),
});

const regionResolutionSchema = z.discriminatedUnion('state', [
  confidentResolutionSchema,
  ambiguousResolutionSchema,
  unknownResolutionSchema,
]);

const decisionStateSchema = z.enum(['CONFIDENT', 'AMBIGUOUS', 'UNKNOWN_WITH_CATEGORY', 'UNKNOWN']);

const decisionReasonCodeSchema = z.enum([
  'CONFIDENT_MATCH',
  'AMBIGUOUS_NARROW_MARGIN',
  'AMBIGUOUS_STRONG_SECOND',
  'DIGER_DOMINANT',
  'LOW_DISH_CONFIDENCE',
  'LOW_CATEGORY_CONFIDENCE',
  'CATEGORY_DISH_MISMATCH',
  'DISH_NOT_IN_DATABASE',
  'CONSISTENCY_GUARD',
]);

const dishCandidateSchema = z.object({
  dishId: z.string().min(1),
  confidence: score,
});

const backendRegionSchema = z
  .object({
    regionId: z.string().min(1),
    bbox: bboxSchema,
    detectionConfidence: score,
    state: decisionStateSchema,
    upperCategory: categoryIdSchema.nullable(),
    upperCategoryConfidence: score,
    candidates: z.array(dishCandidateSchema),
    reasonCode: decisionReasonCodeSchema,
    reasonTr: z.string(),
    resolution: regionResolutionSchema,
  })
  .superRefine((r, ctx) => {
    if (r.state !== r.resolution.state) {
      ctx.addIssue({
        code: 'custom',
        message: `Bölge durumu ("${r.state}") ile çözüm durumu ("${r.resolution.state}") uyuşmuyor`,
        path: ['resolution', 'state'],
      });
    }
  });

const thresholdsSchema = z.object({
  detectionMin: score,
  categoryMin: score,
  dishConfidentMin: score,
  ambiguityMinTop1: score,
  ambiguityMinTop2: score,
  ambiguityMaxMargin: score,
});

export const backendTrayAnalysisResponseSchema = z
  .object({
    schemaVersion: z.enum(['1.0.0', '2.0.0']),
    modelName: z.string().min(1),
    modelVersion: z.string().min(1),
    inferenceTimeMs: z.number().min(0),
    imageWidth: z.number().int().positive().optional(),
    imageHeight: z.number().int().positive().optional(),
    imageDimensions: z
      .object({
        width: z.number().int().positive(),
        height: z.number().int().positive(),
      })
      .optional(),
    discardedRegionCount: z.number().int().min(0).default(0),
    thresholds: thresholdsSchema.optional(),
    regions: z.array(backendRegionSchema),
    trayAllergenSummary: z.array(resolvedAllergenWarningSchema),
  })
  .superRefine((r, ctx) => {
    if (!r.imageDimensions && (r.imageWidth === undefined || r.imageHeight === undefined)) {
      ctx.addIssue({
        code: 'custom',
        message: 'imageWidth/imageHeight veya imageDimensions zorunludur',
        path: ['imageDimensions'],
      });
    }
    const seen = new Set<string>();
    r.regions.forEach((region, i) => {
      if (seen.has(region.regionId)) {
        ctx.addIssue({
          code: 'custom',
          message: `regionId benzersiz olmalı: "${region.regionId}"`,
          path: ['regions', i, 'regionId'],
        });
      }
      seen.add(region.regionId);
    });
  })
  .transform((r) => ({
    schemaVersion: '2.0.0' as const,
    modelName: r.modelName,
    modelVersion: r.modelVersion,
    inferenceTimeMs: r.inferenceTimeMs,
    imageDimensions: r.imageDimensions ?? {
      width: r.imageWidth ?? 1280,
      height: r.imageHeight ?? 960,
    },
    discardedRegionCount: r.discardedRegionCount,
    ...(r.thresholds ? { thresholds: r.thresholds } : {}),
    regions: r.regions,
    trayAllergenSummary: r.trayAllergenSummary,
  }));

/** Hem { id, nameTr } hem de v1.py'nin { dishId, dishNameTr } biçimini kabul eder. */
const rawCatalogDishSchema = z
  .object({
    id: z.string().min(1).optional(),
    dishId: z.string().min(1).optional(),
    nameTr: z.string().min(1).optional(),
    dishNameTr: z.string().min(1).optional(),
    categoryId: categoryIdSchema,
    shortDescriptionTr: z.string().nullable().optional().transform((v) => v ?? ''),
    visuallySimilarDishIds: z.array(z.string()).default([]),
    ingredients: z.array(resolvedDishIngredientSchema).default([]),
    sources: z.array(recipeSourceSchema).default([]),
    allergens: z.array(resolvedAllergenWarningSchema).default([]),
    sourceDiscrepancySummaryTr: z.string().nullable().optional().transform((v) => v ?? undefined),
  })
  .superRefine((d, ctx) => {
    if (!d.id && !d.dishId) {
      ctx.addIssue({ code: 'custom', message: 'id veya dishId zorunludur', path: ['id'] });
    }
    if (!d.nameTr && !d.dishNameTr) {
      ctx.addIssue({ code: 'custom', message: 'nameTr veya dishNameTr zorunludur', path: ['nameTr'] });
    }
  })
  .transform(
    (d): CatalogDishItem => ({
      id: (d.id ?? d.dishId)!,
      nameTr: (d.nameTr ?? d.dishNameTr)!,
      categoryId: d.categoryId,
      shortDescriptionTr: d.shortDescriptionTr,
      visuallySimilarDishIds: d.visuallySimilarDishIds,
      ingredients: d.ingredients as CatalogDishItem['ingredients'],
      sources: d.sources as CatalogDishItem['sources'],
      allergens: d.allergens as CatalogDishItem['allergens'],
      ...(d.sourceDiscrepancySummaryTr ? { sourceDiscrepancySummaryTr: d.sourceDiscrepancySummaryTr } : {}),
    }),
  );

const tgkGroupItemSchema = z.object({
  group: allergenGroupSchema,
  ingredientNamesTr: z.array(z.string()),
  basisNotesTr: z.array(z.string()),
  dishCount: z.number().int().min(0),
});

function buildTgkFromGroups(
  allergenGroups: z.infer<typeof allergenGroupSchema>[],
  dishes: CatalogDishItem[],
): CatalogTgkGroupItem[] {
  return allergenGroups.map((group) => {
    const matching = dishes.filter((d) => d.allergens.some((a) => a.allergen.id === group.id));
    const ingNames = Array.from(
      new Set(
        matching.flatMap((d) =>
          d.allergens.filter((a) => a.allergen.id === group.id).flatMap((a) => a.triggerIngredientsTr),
        ),
      ),
    );
    return {
      group,
      ingredientNamesTr: ingNames,
      basisNotesTr: [],
      dishCount: matching.length,
    };
  });
}

const catalogObjectSchema = z
  .object({
    categories: z
      .array(
        z.object({
          id: categoryIdSchema,
          nameTr: z.string().min(1),
          eyebrowTr: z.string().min(1),
          descriptionTr: z.string().optional(),
          sortOrder: z.number().int().optional(),
        }),
      )
      .default([]),
    dishes: z.array(rawCatalogDishSchema),
    tgkGroups: z.array(tgkGroupItemSchema).optional(),
    allergenGroups: z.array(allergenGroupSchema).optional(),
  })
  .transform(
    (obj): BackendCatalogResponse => ({
      categories: obj.categories as BackendCatalogResponse['categories'],
      dishes: obj.dishes,
      tgkGroups:
        obj.tgkGroups && obj.tgkGroups.length > 0
          ? obj.tgkGroups
          : obj.allergenGroups
            ? buildTgkFromGroups(obj.allergenGroups, obj.dishes)
            : [],
    }),
  );

/** GET /v1/dishes: doğrudan dizi [...] veya v1.py'nin { dishes, categories, allergenGroups } nesnesi kabul edilir. */
export const backendCatalogResponseSchema = z.union([
  catalogObjectSchema,
  z.array(rawCatalogDishSchema).transform(
    (dishes): BackendCatalogResponse => ({
      categories: [],
      dishes,
      tgkGroups: [],
    }),
  ),
]);

export const healthResponseSchema = z.object({
  status: z.string(),
  modelLoaded: z.boolean(),
  modelName: z.string(),
  modelVersion: z.string(),
  schemaVersion: z.string(),
});

export const modelInfoResponseSchema = z.object({
  modelName: z.string(),
  modelVersion: z.string(),
  supportedCategories: z.array(categoryIdSchema),
  supportedDishIds: z.array(z.string()),
  recommendedThresholds: thresholdsSchema.optional(),
});

export const apiErrorResponseSchema = z.object({
  error: z.object({
    code: z.enum(['IMAGE_TOO_BLURRY', 'INVALID_IMAGE', 'MODEL_NOT_READY', 'INTERNAL_ERROR']),
    message: z.string(),
  }),
});

function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 3)
    .map((i) => `${i.path.length ? i.path.join('.') : 'kök'}: ${i.message}`)
    .join('; ');
}

export function parseBackendTrayAnalysisResponse(json: unknown): BackendTrayAnalysisResponse {
  const result = backendTrayAnalysisResponseSchema.safeParse(json);
  if (!result.success) {
    throw new InferenceError(
      'SCHEMA_MISMATCH',
      `Sunucu yanıtı beklenen sözleşmeye uymuyor (${describeIssues(result.error)}).`,
      { cause: result.error },
    );
  }
  return result.data as BackendTrayAnalysisResponse;
}

export function parseBackendCatalogResponse(json: unknown): BackendCatalogResponse {
  const result = backendCatalogResponseSchema.safeParse(json);
  if (!result.success) {
    throw new InferenceError(
      'SCHEMA_MISMATCH',
      `Katalog yanıtı beklenen sözleşmeye uymuyor (${describeIssues(result.error)}).`,
      { cause: result.error },
    );
  }
  return result.data;
}

export function parseHealthResponse(json: unknown): HealthResponse {
  const result = healthResponseSchema.safeParse(json);
  if (!result.success) {
    throw new InferenceError('SCHEMA_MISMATCH', `Sağlık yanıtı geçersiz (${describeIssues(result.error)}).`, {
      cause: result.error,
    });
  }
  return result.data;
}

export function parseModelInfoResponse(json: unknown): ModelInfoResponse {
  const result = modelInfoResponseSchema.safeParse(json);
  if (!result.success) {
    throw new InferenceError('SCHEMA_MISMATCH', `Model bilgisi yanıtı geçersiz (${describeIssues(result.error)}).`, {
      cause: result.error,
    });
  }
  return result.data as ModelInfoResponse;
}

export type _ApiErrCheck = z.infer<typeof apiErrorResponseSchema> extends ApiErrorResponse ? true : never;
