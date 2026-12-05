import type { TextStyle } from 'react-native';
import {
  Lora_600SemiBold,
  Lora_700Bold,
} from '@expo-google-fonts/lora';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
} from '@expo-google-fonts/jetbrains-mono';

/** Font ailesi sabitleri (useFonts anahtarlarıyla aynı). */
export const fontFamilies = {
  serifSemiBold: 'Lora_600SemiBold',
  serifBold: 'Lora_700Bold',
  sansRegular: 'PlusJakartaSans_400Regular',
  sansMedium: 'PlusJakartaSans_500Medium',
  sansSemiBold: 'PlusJakartaSans_600SemiBold',
  sansBold: 'PlusJakartaSans_700Bold',
  monoMedium: 'JetBrainsMono_500Medium',
  monoSemiBold: 'JetBrainsMono_600SemiBold',
} as const;

/** expo-font useFonts için yüklenecek font varlıkları. */
export const fontAssets = {
  Lora_600SemiBold,
  Lora_700Bold,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
} as const;

/** DESIGN.md §3 tipografi rolleri (React Native TextStyle). */
export const typography = {
  /** Ana ekran başlığı. */
  display: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.4,
  },
  /** Seçili yemek adı. */
  dishTitle: {
    fontFamily: fontFamilies.serifSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.2,
  },
  /** Bölüm başlıkları. */
  sectionTitle: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 16,
    lineHeight: 22,
  },
  /** Kategori kaşı (büyük harf). */
  eyebrow: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.9,
    textTransform: 'none',
  },
  /** Açıklama ve uyarı metinleri. */
  body: {
    fontFamily: fontFamilies.sansRegular,
    fontSize: 15,
    lineHeight: 22,
  },
  /** Malzeme etiketleri, liste öğeleri. */
  bodyMedium: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 14,
    lineHeight: 20,
  },
  /** Kaynak adları, erişim tarihleri, yasal not. */
  caption: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 12,
    lineHeight: 16,
  },
  /** Güven yüzdesi, eşik ve süre gibi sayısal veriler. */
  monoMetric: {
    fontFamily: fontFamilies.monoSemiBold,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
} as const satisfies Record<string, TextStyle>;

export type TypographyRole = keyof typeof typography;
