import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { brand, categoryColors, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { hairline, radii, screenPaddingX, spacing, touchTarget } from '../../theme/tokens';
import { categories } from '../../data';
import type { UpperCategoryId } from '../../types/taxonomy';

export type CategoryFilter = 'all' | UpperCategoryId;

interface CategoryFilterChipsProps {
  value: CategoryFilter;
  onChange: (value: CategoryFilter) => void;
}

/** Kategori filtre çipleri: Tümü + categories.json sırası. */
export function CategoryFilterChips({ value, onChange }: CategoryFilterChipsProps) {
  const options: { id: CategoryFilter; label: string }[] = [
    { id: 'all', label: 'Tümü' },
    ...categories.map((c) => ({ id: c.id as CategoryFilter, label: c.nameTr })),
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.content}
      style={styles.scroll}
      accessibilityRole="radiogroup"
      accessibilityLabel="Kategori filtresi"
    >
      {options.map((o) => {
        const selected = o.id === value;
        const accent = o.id === 'all' ? brand.primary : categoryColors[o.id].stroke;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={o.label}
            onPress={() => {
              if (!selected) {
                void Haptics.selectionAsync();
                onChange(o.id);
              }
            }}
            style={[styles.chip, selected && { borderColor: accent, borderWidth: 2, backgroundColor: surfaces.card }]}
          >
            <Text style={[styles.label, selected && { color: ink.primary, fontFamily: typography.sectionTitle.fontFamily }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, marginHorizontal: -screenPaddingX },
  content: { paddingHorizontal: screenPaddingX, gap: spacing.sm },
  chip: {
    minHeight: touchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.button,
    borderWidth: hairline,
    borderColor: surfaces.border,
    backgroundColor: surfaces.cardSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { ...typography.bodyMedium, color: ink.secondary },
});
