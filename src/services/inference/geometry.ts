import type { NormalizedBoundingBox } from '../../types/inference';

export interface PixelRect {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/**
 * Normalize bbox'ı piksel dikdörtgenine çevirir; her kenara paddingRatio (kutu boyutuna oranla)
 * pay ekler, görsel sınırlarına kırpar. Sonuçlar tam sayıdır ve en az 1px'dir.
 */
export function normalizedBoxToPixelRect(
  bbox: NormalizedBoundingBox,
  width: number,
  height: number,
  paddingRatio = 0.04,
): PixelRect {
  const padX = bbox.width * paddingRatio;
  const padY = bbox.height * paddingRatio;
  const x0 = Math.max(0, bbox.x - padX);
  const y0 = Math.max(0, bbox.y - padY);
  const x1 = Math.min(1, bbox.x + bbox.width + padX);
  const y1 = Math.min(1, bbox.y + bbox.height + padY);

  const originX = Math.min(Math.max(0, Math.floor(x0 * width)), Math.max(0, width - 1));
  const originY = Math.min(Math.max(0, Math.floor(y0 * height)), Math.max(0, height - 1));
  const right = Math.min(width, Math.max(originX + 1, Math.ceil(x1 * width)));
  const bottom = Math.min(height, Math.max(originY + 1, Math.ceil(y1 * height)));
  return { originX, originY, width: right - originX, height: bottom - originY };
}
