import { StyleSheet, Text, View } from 'react-native';
import { Info } from 'lucide-react-native';
import { ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { iconStrokeWidth, radii, spacing } from '../../theme/tokens';
import { recipeBasedAllergensLabelTr, sourceVariantLabelTr } from '../../theme/brand';
import { getDishById } from '../../data';
import type { AnalyzedRegion } from '../../types/analysis';
import { CategoryEyebrow } from '../common/CategoryEyebrow';
import { ConfidenceMetric } from '../common/ConfidenceMetric';
import { SectionHeader } from '../common/SectionHeader';
import { AllergenBadge } from './AllergenBadge';
import { IngredientList } from './IngredientList';
import { RecipeSourcesAccordion } from './RecipeSourcesAccordion';

/** Durum 1 — CONFIDENT: alerjenler en üstte (standart / kaynak farkı ayrı), içindekiler, ≥2 kaynak. */
export function ConfidentDishPanel({ region }: { region: AnalyzedRegion }) {
  const res = region.resolution;
  if (res.state !== 'CONFIDENT') return null;
  const dishRecord = getDishById(res.dish.dishId);
  const standard = res.allergens.filter((a) => a.certaintyType === 'standard');
  const variant = res.allergens.filter((a) => a.certaintyType === 'source_variant');
  const similar = (dishRecord?.visuallySimilarDishIds ?? [])
    .map((id) => getDishById(id)?.nameTr)
    .filter((n): n is string => Boolean(n));
  const summary = res.dish.sourceDiscrepancySummaryTr ?? dishRecord?.sourceDiscrepancySummaryTr;

  return (
    <View style={styles.root}>
      <View style={styles.titleRow}>
        <View style={styles.titleTexts}>
          <CategoryEyebrow categoryId={res.dish.categoryId} />
          <Text style={styles.title}>{res.dish.dishNameTr}</Text>
        </View>
        <ConfidenceMetric value={res.dish.confidence} />
      </View>

      <View style={styles.section}>
        <SectionHeader title={recipeBasedAllergensLabelTr} />
        {standard.length > 0 ? (
          <View style={styles.group}>
            <Text style={styles.groupTitle}>Standart Reçete Alerjenleri</Text>
            {standard.map((w) => (
              <AllergenBadge key={w.allergen.id} warning={w} />
            ))}
          </View>
        ) : null}
        {variant.length > 0 ? (
          <View style={styles.group}>
            <Text style={styles.groupTitle}>Kaynak Farklılığı / Olası Alerjenler</Text>
            <Text style={styles.groupSub}>{sourceVariantLabelTr}</Text>
            {variant.map((w) => (
              <AllergenBadge key={w.allergen.id} warning={w} />
            ))}
          </View>
        ) : null}
        {standard.length === 0 && variant.length === 0 ? <AllergenBadge tier="none_listed" /> : null}
      </View>

      {summary ? (
        <View style={styles.summaryBox} accessible accessibilityLabel={`Kaynak farklılığı notu. ${summary}`}>
          <Info size={16} color={ink.secondary} strokeWidth={iconStrokeWidth} />
          <View style={styles.summaryTexts}>
            <Text style={styles.summaryTitle}>Kaynak farklılığı notu</Text>
            <Text style={styles.summaryText}>{summary}</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="İçindekiler" />
        <IngredientList dishId={res.dish.dishId} />
        {similar.length > 0 ? (
          <Text style={styles.similar}>{`Görsel olarak benzer: ${similar.join(', ')}`}</Text>
        ) : null}
      </View>

      {dishRecord ? <RecipeSourcesAccordion sources={dishRecord.sources} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xl },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  titleTexts: { flex: 1, flexShrink: 1, gap: 2 },
  title: { ...typography.dishTitle, color: ink.primary },
  section: { gap: spacing.md },
  group: { gap: spacing.sm },
  groupTitle: { ...typography.bodyMedium, fontFamily: typography.sectionTitle.fontFamily, color: ink.primary },
  groupSub: { ...typography.caption, color: ink.secondary },
  summaryBox: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.card,
    backgroundColor: surfaces.cardSubtle,
    borderWidth: 1,
    borderColor: surfaces.border,
  },
  summaryTexts: { flex: 1, flexShrink: 1, gap: 2 },
  summaryTitle: { ...typography.caption, color: ink.primary },
  summaryText: { ...typography.bodyMedium, color: ink.secondary },
  similar: { ...typography.caption, color: ink.muted },
});
