import { z } from 'zod';
import type {
  ApiErrorResponse,
  HealthResponse,
  ModelInfoResponse,
  RawTrayInferenceResponse,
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

const categoryPredictionSchema = z.object({
  categoryId: categoryIdSchema,
  confidence: score,
});

const dishPredictionSchema = z.object({
  dishId: z.string().min(1),
  confidence: score,
});

const ALLERGEN_KEY_PATTERN = /allergen|alerjen/i;

/**
 * Ham JSON üzerinde, herhangi bir derinlikte anahtarı "allergen"/"alerjen" içeren alanları arar
 * (sözleşme §1.3). Bulunan her yol için yol dizgesi döner (sessiz silme yapılmaz).
 */
function findAllergenKeyPaths(value: unknown, path: string, out: string[], depth = 0): void {
  if (depth > 32 || typeof value !== 'object' || value === null) return;
  if (Array.isArray(value)) {
    value.forEach((item, i) => findAllergenKeyPaths(item, `${path}[${i}]`, out, depth + 1));
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const childPath = path ? `${path}.${key}` : key;
    if (ALLERGEN_KEY_PATTERN.test(key)) out.push(childPath);
    findAllergenKeyPaths(child, childPath, out, depth + 1);
  }
}

/** Ayrıştırmadan ÖNCE çalışır; alerjen alanı içeren yanıtı açık Türkçe mesajla reddeder. */
const allergenFreeGuard = z.unknown().superRefine((value, ctx) => {
  const paths: string[] = [];
  findAllergenKeyPaths(value, '', paths);
  for (const p of paths) {
    ctx.addIssue({
      code: 'custom',
      message: `Model yanıtı alerjen alanı ("${p}") içeremez. Alerjenler yalnızca reçete veritabanından türetilir.`,
    });
  }
});

const regionSchema = z
  .object({
    regionId: z.string().min(1),
    bbox: bboxSchema,
    detectionConfidence: score,
    categoryPredictions: z.array(categoryPredictionSchema).min(2),
    dishPredictions: z.array(dishPredictionSchema).min(3),
  })
  .superRefine((r, ctx) => {
    const seenCategories = new Set<string>();
    r.categoryPredictions.forEach((p, i) => {
      if (seenCategories.has(p.categoryId)) {
        ctx.addIssue({
          code: 'custom',
          message: `Aynı bölgede categoryId tekrar edemez: "${p.categoryId}"`,
          path: ['categoryPredictions', i, 'categoryId'],
        });
      }
      seenCategories.add(p.categoryId);
    });
    const seenDishes = new Set<string>();
    r.dishPredictions.forEach((p, i) => {
      if (seenDishes.has(p.dishId)) {
        ctx.addIssue({
          code: 'custom',
          message: `Aynı bölgede dishId tekrar edemez: "${p.dishId}"`,
          path: ['dishPredictions', i, 'dishId'],
        });
      }
      seenDishes.add(p.dishId);
    });
  });

const rawTrayObjectSchema = z
  .object({
    schemaVersion: z.literal('1.0.0'),
    modelName: z.string().min(1),
    modelVersion: z.string().min(1),
    inferenceTimeMs: z.number().min(0),
    imageDimensions: z.object({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    }),
    regions: z.array(regionSchema),
  })
  .superRefine((r, ctx) => {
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
  });

/**
 * Ham model yanıtı şeması: önce alerjen alanı taraması, sonra sözleşme alanlarını (bilinmeyen
 * anahtarlar atılarak) doğrulayan nesne şeması.
 */
export const rawTrayInferenceResponseSchema = allergenFreeGuard.pipe(rawTrayObjectSchema);

const thresholdsSchema = z.object({
  detectionMin: score,
  categoryMin: score,
  dishConfidentMin: score,
  ambiguityMinTop1: score,
  ambiguityMinTop2: score,
  ambiguityMaxMargin: score,
});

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
  recommendedThresholds: thresholdsSchema,
});

export const apiErrorResponseSchema = z.object({
  error: z.object({
    code: z.enum(['IMAGE_TOO_BLURRY', 'INVALID_IMAGE', 'MODEL_NOT_READY', 'INTERNAL_ERROR']),
    message: z.string(),
  }),
});

// Derleme zamanı sözleşme uyumu: şema çıktısı src/types ile atanabilir olmalı.
type _RawOk = z.infer<typeof rawTrayInferenceResponseSchema> extends RawTrayInferenceResponse ? true : never;
type _HealthOk = z.infer<typeof healthResponseSchema> extends HealthResponse ? true : never;
type _InfoOk = z.infer<typeof modelInfoResponseSchema> extends ModelInfoResponse ? true : never;
type _ErrOk = z.infer<typeof apiErrorResponseSchema> extends ApiErrorResponse ? true : never;
export const SCHEMA_CONTRACT_CHECK: [_RawOk, _HealthOk, _InfoOk, _ErrOk] = [true, true, true, true];

function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 3)
    .map((i) => `${i.path.length ? i.path.join('.') : 'kök'}: ${i.message}`)
    .join('; ');
}

/** Ham JSON'u doğrular; başarısızsa InferenceError('SCHEMA_MISMATCH') fırlatır. */
export function parseRawTrayInferenceResponse(json: unknown): RawTrayInferenceResponse {
  const result = rawTrayInferenceResponseSchema.safeParse(json);
  if (!result.success) {
    throw new InferenceError(
      'SCHEMA_MISMATCH',
      `Model yanıtı beklenen sözleşmeye uymuyor (${describeIssues(result.error)}).`,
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
  return result.data;
}
