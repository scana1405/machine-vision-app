import { StyleSheet, Text } from 'react-native';
import { categoryColors, ink } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { getCategoryById } from '../../data';
import type { UpperCategoryId } from '../../types/taxonomy';

interface CategoryEyebrowProps {
  categoryId: UpperCategoryId | null;
  fallbackTr?: string;
}

/** Üst kategori kaşı (ÇORBA, TATLI...). Büyük harf metni categories.json'dan gelir. */
export function CategoryEyebrow({ categoryId, fallbackTr = 'KATEGORİ BELİRSİZ' }: CategoryEyebrowProps) {
  const meta = categoryId ? getCategoryById(categoryId) : undefined;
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
