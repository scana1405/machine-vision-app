/**
 * Tepsi renk sistemi — DESIGN.md §2 ile birebir.
 * Renk tek başına anlam taşımaz; karar durumları ayrıca çizgi stili ve ikon ile ayrışır.
 */

/** Yüzey paleti: sıcak keten / porselen tonları. */
export const surfaces = {
  canvas: '#F6F2EA',
  card: '#FFFDF9',
  cardSubtle: '#EFE9DD',
  border: '#E2D9C9',
  borderStrong: '#CBBFA9',
  scrim: 'rgba(28, 24, 20, 0.56)',
} as const;

/** Metin (mürekkep) paleti. */
export const ink = {
  primary: '#1E1A16',
  secondary: '#574F46',
  muted: '#877D71',
  inverse: '#FFFDF9',
} as const;

/** Marka ve eylem renkleri (Zaim bordo-kil). */
export const brand = {
  primary: '#8C232A',
  primaryPressed: '#6F1A20',
  primaryTint: '#F9ECEC',
  warmDark: '#26211D',
} as const;

/** Üst kategori renkleri: sınırlayıcı kutu (stroke), zemin (bg) ve metin (text). */
export const categoryColors = {
  corba: { stroke: '#C2591A', bg: '#FDF1E8', text: '#8C3B0B' },
  ana_yemek: { stroke: '#8C232A', bg: '#F9ECEC', text: '#6D181E' },
  yardimci_yemek: { stroke: '#A67414', bg: '#FBF5E4', text: '#734F09' },
  tatli: { stroke: '#6B3A6E', bg: '#F5ECF6', text: '#4E2651' },
  yan_urun: { stroke: '#3B6B4B', bg: '#EBF4EE', text: '#264A32' },
} as const;

/** Karar durumu renkleri; boxDash: undefined = düz, [6,4] = kesikli, [2,4] = noktalı çizgi. */
export const decisionColors = {
  CONFIDENT: {
    border: '#2E6A47',
    bg: '#ECF5EF',
    text: '#1F4D32',
    boxDash: undefined,
  },
  AMBIGUOUS: {
    border: '#B45309',
    bg: '#FEF6E7',
    text: '#7C3606',
    boxDash: [6, 4],
  },
  UNKNOWN_WITH_CATEGORY: {
    border: '#5E5851',
    bg: '#F0EDE7',
    text: '#3F3A35',
    boxDash: [2, 4],
  },
  UNKNOWN: {
    border: '#5E5851',
    bg: '#F0EDE7',
    text: '#3F3A35',
    boxDash: [2, 4],
  },
} as const;

/** Alerjen risk kademeleri: yalnızca 3 anlamlı seviye. none_listed nötrdür, asla yeşil değildir. */
export const allergenSeverityColors = {
  /** Reçetedeki standart malzemeden türeyen olası alerjen. */
  standard: {
    bg: '#FCECEC',
    border: '#DFB1B1',
    text: '#8F1D1D',
    icon: '#B42323',
  },
  /** Kaynaklar arası tarif farkından türeyen olası alerjen. */
  source_variant: {
    bg: '#FCF4E2',
    border: '#E5CA8B',
    text: '#7A4B08',
    icon: '#A16207',
  },
  /** Kayıtlı reçetede TGK alerjeni bulunmadı (nötr bilgi, güvence değil). */
  none_listed: {
    bg: '#EFECE6',
    border: '#D6CFC2',
    text: '#4A443D',
    icon: '#6B6359',
  },
} as const;

/** Kamera ekranı üst bilgi hapı için yarı saydam koyu kömür yüzey. */
export const overlay = {
  pill: '#1E1A16CC',
} as const;
