import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { NormalizedBoundingBox } from '../../types/inference';
import { normalizedBoxToPixelRect } from './geometry';

export { normalizedBoxToPixelRect } from './geometry';

export interface PreprocessOptions {
  /** Uzun kenar üst sınırı (px). Varsayılan 1280. */
  maxEdge?: number;
  /** JPEG kalitesi [0,1]. Varsayılan 0.85. */
  compress?: number;
}

export interface PreprocessedImage {
  uri: string;
  width: number;
  height: number;
}

/**
 * Görseli uzun kenarı maxEdge olacak şekilde küçültür (küçükse büyütmez) ve JPEG olarak kaydeder.
 * EXIF yönlendirmesi, yükleme sırasında uygulanır; çıktı dik pikseller içerir.
 */
export async function preprocessTrayImage(
  uri: string,
  { maxEdge = 1280, compress = 0.85 }: PreprocessOptions = {},
): Promise<PreprocessedImage> {
  const released: { release(): void }[] = [];
  const track = <T extends { release(): void }>(obj: T): T => {
    released.push(obj);
    return obj;
  };
  try {
    // İlk geçiş: gerçek (EXIF düzeltilmiş) boyutu öğren.
    const probeCtx = track(ImageManipulator.manipulate(uri));
    const probe = track(await probeCtx.renderAsync());
    const { width, height } = probe;
    const longEdge = Math.max(width, height);

    let ref = probe;
    if (longEdge > maxEdge) {
      const ctx = track(ImageManipulator.manipulate(probe));
      ctx.resize(width >= height ? { width: maxEdge } : { height: maxEdge });
      ref = track(await ctx.renderAsync());
    }
    const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress });
    return { uri: saved.uri, width: saved.width, height: saved.height };
  } finally {
    for (const obj of released) {
      try {
        obj.release();
      } catch {
        // Zaten bırakılmış olabilir.
      }
    }
  }
}

/** Bölgeyi kırpar ve küçük bir önizleme JPEG'i olarak kaydeder; yerel uri döner. */
export async function cropRegionThumbnail(
  imageUri: string,
  imageWidth: number,
  imageHeight: number,
  bbox: NormalizedBoundingBox,
  maxEdge = 360,
): Promise<string> {
  const rect = normalizedBoxToPixelRect(bbox, imageWidth, imageHeight);
  const released: { release(): void }[] = [];
  try {
    const ctx = ImageManipulator.manipulate(imageUri);
    released.push(ctx);
    ctx.crop(rect);
    if (Math.max(rect.width, rect.height) > maxEdge) {
      ctx.resize(rect.width >= rect.height ? { width: maxEdge } : { height: maxEdge });
    }
    const ref = await ctx.renderAsync();
    released.push(ref);
    const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    return saved.uri;
  } finally {
    for (const obj of released) {
      try {
        obj.release();
      } catch {
        // Zaten bırakılmış olabilir.
      }
    }
  }
}
