import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronUp, Link2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { allergenSeverityColors, brand, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { cardPadding, hairline, iconStrokeWidth, radii, spacing, touchTarget } from '../../theme/tokens';
import { recipeBasedAllergensLabelTr, sourceVariantLabelTr } from '../../theme/brand';
import { CategoryEyebrow } from '../common/CategoryEyebrow';
import { AllergenBadge } from '../detail/AllergenBadge';
import { IngredientList } from '../detail/IngredientList';
import { RecipeSourcesAccordion } from '../detail/RecipeSourcesAccordion';
import type { CatalogDishEntry } from './catalogData';

interface CatalogDishCardProps {
  entry: CatalogDishEntry;
  allDishes: readonly CatalogDishEntry[];
  expanded: boolean;
  onToggle: (dishId: string) => void;
  onOpenSimilar: (dishId: string) => void;
}

/** Genişleyebilir yemek kartı (sunucudan gelen katalog verisini gösterir). */
export function CatalogDishCard({ entry, allDishes, expanded, onToggle, onOpenSimilar }: CatalogDishCardProps) {
  const dish = entry;
  const Chevron = expanded ? ChevronUp : ChevronDown;
  const standard = dish.allergens.filter((a) => a.certaintyType === 'standard');
  const variants = dish.allergens.filter((a) => a.certaintyType === 'source_variant');
  const similar = dish.visuallySimilarDishIds
    .map((id) => allDishes.find((d) => d.id === id))
    .filter((d): d is CatalogDishEntry => d !== undefined);

  return (
    <View style={[styles.card, expanded && styles.cardOpen]}>
      <Pressable
        onPress={() => {
          void Haptics.selectionAsync();
          onToggle(dish.id);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${dish.nameTr}, ${dish.allergens.length} olası alerjen grubu`}
        accessibilityHint={expanded ? 'Reçete ayrıntılarını gizle' : 'Reçete ayrıntılarını göster'}
        style={styles.head}
      >
        <View style={styles.headTexts}>
          <CategoryEyebrow categoryId={dish.categoryId} />
          <Text style={styles.name}>{dish.nameTr}</Text>
          <Text style={styles.desc}>{dish.shortDescriptionTr}</Text>
          <View style={styles.badges}>
            {dish.allergens.length === 0 ? (
              <Text style={styles.noneText}>Kayıtlı temel reçetede TGK alerjeni eşleşmedi</Text>
            ) : (
              dish.allergens.map((w) => <AllergenBadge key={w.allergen.id} warning={w} compact />)
            )}
          </View>
        </View>
        <Chevron size={20} color={ink.secondary} strokeWidth={iconStrokeWidth} />
      </Pressable>

      {expanded ? (
        <View style={styles.body}>
          <View style={styles.block}>
            <Text style={styles.blockTitle}>{recipeBasedAllergensLabelTr}</Text>
            {dish.allergens.length === 0 ? (
              <AllergenBadge tier="none_listed" />
            ) : (
              <>
                {standard.map((w) => (
                  <AllergenBadge key={w.allergen.id} warning={w} />
                ))}
                {variants.length > 0 ? <Text style={styles.subLabel}>{sourceVariantLabelTr}</Text> : null}
                {variants.map((w) => (
                  <AllergenBadge key={w.allergen.id} warning={w} />
                ))}
              </>
            )}
            {dish.sourceDiscrepancySummaryTr ? (
              <Text style={styles.discrepancy}>{dish.sourceDiscrepancySummaryTr}</Text>
            ) : null}
          </View>

          {dish.ingredients.length > 0 ? (
            <View style={styles.block}>
              <Text style={styles.blockTitle}>İçindekiler</Text>
              <IngredientList ingredients={dish.ingredients} allergens={dish.allergens} />
            </View>
          ) : null}

          {similar.length > 0 ? (
            <View style={styles.block}>
              <Text style={styles.blockTitle}>Görsel olarak benzer</Text>
              <Text style={styles.similarNote}>
                Bu yemek görsel olarak aşağıdakilerle karıştırılabilir; model kararsız kalırsa iki yemeğin alerjenleri birlikte gösterilir.
              </Text>
              {similar.map((s) => (
                <Pressable
                  key={s.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    onOpenSimilar(s.id);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.nameTr} yemeğine git`}
                  style={styles.similarBtn}
                >
                  <Link2 size={16} color={brand.primary} strokeWidth={iconStrokeWidth} />
                  <Text style={styles.similarText}>{s.nameTr}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <RecipeSourcesAccordion sources={dish.sources} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.card,
    borderWidth: hairline,
    borderColor: surfaces.border,
    backgroundColor: surfaces.card,
    overflow: 'hidden',
  },
  cardOpen: { borderColor: surfaces.borderStrong },
  head: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: cardPadding,
  },
  headTexts: { flex: 1, flexShrink: 1, gap: spacing.xs },
  name: { ...typography.dishTitle, color: ink.primary },
  desc: { ...typography.body, color: ink.secondary },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  noneText: { ...typography.caption, color: allergenSeverityColors.none_listed.text },
  body: {
    gap: spacing.xl,
    paddingHorizontal: cardPadding,
    paddingBottom: cardPadding,
    paddingTop: spacing.lg,
    borderTopWidth: hairline,
    borderTopColor: surfaces.border,
  },
  block: { gap: spacing.sm },
  blockTitle: { ...typography.sectionTitle, color: ink.primary },
  subLabel: { ...typography.caption, color: allergenSeverityColors.source_variant.text, marginTop: spacing.xs },
  discrepancy: {
    ...typography.bodyMedium,
    color: ink.secondary,
    padding: spacing.md,
    borderRadius: radii.badge,
    backgroundColor: surfaces.cardSubtle,
  },
  similarNote: { ...typography.bodyMedium, color: ink.secondary },
  similarBtn: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.button,
    borderWidth: hairline,
    borderColor: surfaces.border,
    backgroundColor: surfaces.cardSubtle,
  },
  similarText: { ...typography.bodyMedium, color: brand.primary, flexShrink: 1 },
});
