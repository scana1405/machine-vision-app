import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { allergenSeverityColors, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radii, spacing, touchTarget } from '../../theme/tokens';
import { getAllergensForIngredient, getDishById, getIngredientById } from '../../data';

interface IngredientListProps {
  dishId: string;
}

/** İçindekiler: sade etiketler; alerjen tetikleyen malzemede işaret noktası, değişkenlerde "(değişken)". */
export function IngredientList({ dishId }: IngredientListProps) {
  const dish = getDishById(dishId);
  const [openNote, setOpenNote] = useState<string | null>(null);
  if (!dish) return null;

  const activeNote = dish.ingredients.find((e) => e.ingredientId === openNote && e.variantNoteTr);

  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        {dish.ingredients.map((entry) => {
          const ing = getIngredientById(entry.ingredientId);
          if (!ing) return null;
          const trigger = getAllergensForIngredient(entry.ingredientId).length > 0;
          const variant = entry.isOptionalOrSourceVariant;
          const dotColor = variant ? allergenSeverityColors.source_variant.icon : allergenSeverityColors.standard.icon;
          const label = `${ing.nameTr}${variant ? ' (değişken)' : ''}`;
          const content = (
            <>
              {trigger ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
              <Text style={styles.chipText}>{label}</Text>
            </>
          );
          const a11y = `${label}${trigger ? ', alerjen eşleşmesi olan malzeme' : ''}`;
          if (variant && entry.variantNoteTr) {
            return (
              <Pressable
                key={entry.ingredientId}
                onPress={() => setOpenNote((cur) => (cur === entry.ingredientId ? null : entry.ingredientId))}
                accessibilityRole="button"
                accessibilityLabel={a11y}
                accessibilityHint="Kaynak notunu göster"
                style={[styles.chip, styles.chipPressable, openNote === entry.ingredientId && styles.chipActive]}
              >
                {content}
              </Pressable>
            );
          }
          return (
            <View key={entry.ingredientId} style={styles.chip} accessible accessibilityLabel={a11y}>
              {content}
            </View>
          );
        })}
      </View>
      {activeNote?.variantNoteTr ? <Text style={styles.note}>{activeNote.variantNoteTr}</Text> : null}
      <View style={styles.legend}>
        <View style={[styles.dot, { backgroundColor: allergenSeverityColors.standard.icon }]} />
        <Text style={styles.legendText}>Alerjen grubuyla eşleşen malzeme</Text>
      </View>
      <View style={styles.legend}>
        <View style={[styles.dot, { backgroundColor: allergenSeverityColors.source_variant.icon }]} />
        <Text style={styles.legendText}>Kaynağa göre değişen malzeme (değişken)</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.badge,
    backgroundColor: surfaces.cardSubtle,
    borderWidth: 1,
    borderColor: surfaces.border,
    maxWidth: '100%',
  },
  chipPressable: { minHeight: touchTarget, borderStyle: 'dashed' },
  chipActive: { borderColor: surfaces.borderStrong, backgroundColor: surfaces.card },
  chipText: { ...typography.bodyMedium, color: ink.primary, flexShrink: 1 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  note: {
    ...typography.bodyMedium,
    color: ink.secondary,
    padding: spacing.md,
    borderRadius: radii.badge,
    backgroundColor: allergenSeverityColors.source_variant.bg,
  },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { ...typography.caption, color: ink.muted },
});
