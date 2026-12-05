/** Tasarım ölçü tokenları — DESIGN.md §4 (4px ızgara). */

/** Boşluk ölçeği. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/** Ekran yatay kenar boşluğu. */
export const screenPaddingX = 20;

/** Kart iç boşluğu. */
export const cardPadding = 16;

/** Köşe yarıçapları. */
export const radii = {
  card: 14,
  trayPhoto: 16,
  thumbnail: 10,
  button: 12,
  badge: 8,
} as const;

/** Minimum dokunma alanı (px). */
export const touchTarget = 44;

/** Buton yükseklikleri. */
export const buttonHeights = {
  primary: 54,
  secondary: 48,
} as const;

/** Lucide ikon çizgi kalınlığı. */
export const iconStrokeWidth = 1.75;

/** Hairline kenarlık kalınlığı. */
export const hairline = 1;

/** Animasyon süreleri (ms). */
export const motion = {
  fast: 180,
  base: 220,
  slow: 260,
} as const;
