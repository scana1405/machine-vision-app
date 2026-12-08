import { StyleSheet, Text } from 'react-native';
import { categoryColors, ink } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { UPPER_CATEGORY_LABELS_TR } from '../../types/taxonomy';
import type { UpperCategoryId } from '../../types/taxonomy';

interface CategoryEyebrowProps {
  categoryId: UpperCategoryId | null;
  fallbackTr?: string;
}

/** Üst kategori kaşı (ÇORBA, TATLI...). */
export function CategoryEyebrow({ categoryId, fallbackTr = 'KATEGORİ BELİRSİZ' }: CategoryEyebrowProps) {
  const meta = categoryId ? UPPER_CATEGORY_LABELS_TR[categoryId] : undefined;
  if (categoryId && meta) {
    return (
      <Text style={[styles.text, { color: categoryColors[categoryId].text }]} numberOfLines={1}>
        {meta.eyebrowTr.toLocaleUpperCase('tr-TR')}
      </Text>
    );
  }
  return (
    <Text style={[styles.text, { color: ink.muted }]} numberOfLines={1}>
      {fallbackTr.toLocaleUpperCase('tr-TR')}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { ...typography.eyebrow },
});
