import { StyleSheet, Text, View } from 'react-native';
import { Info } from 'lucide-react-native';
import { allergenSeverityColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { iconStrokeWidth, radii, spacing } from '../../theme/tokens';
import { noneListedNoticeTr } from '../../theme/brand';
import type { ResolvedAllergenWarning } from '../../types/database';
import { getAllergenIcon } from './allergenIcons';

type Tier = 'standard' | 'source_variant' | 'none_listed';

interface AllergenBadgeProps {
  warning?: ResolvedAllergenWarning;
  tier?: Tier;
  compact?: boolean;
  showContributions?: boolean;
}

const TIER_LABEL: Record<Tier, string> = {
  standard: 'Standart',
  source_variant: 'Bazı tariflerde',
  none_listed: 'Kayıtta yok',
};

const CERTAINTY_LABEL: Record<'standard' | 'source_variant', string> = {
  standard: 'standart reçete',
  source_variant: 'bazı tariflerde',
};

/**
 * Olası alerjen rozeti. 3 kademe: standard / source_variant / none_listed (nötr taş, asla yeşil değil).
 * Alerjen verisi yalnızca resolver çıktısından (warning) gelir.
 */
export function AllergenBadge({ warning, tier, compact = false, showContributions = false }: AllergenBadgeProps) {
  const effectiveTier: Tier = tier ?? warning?.certaintyType ?? 'none_listed';
  const colors = allergenSeverityColors[effectiveTier];

  if (!warning) {
    // none_listed: nötr bilgi kutusu, kesin güvence verilmez.
    return (
      <View
        style={[styles.noticeBox, { backgroundColor: colors.bg, borderColor: colors.border }]}
        accessible
        accessibilityLabel={noneListedNoticeTr}
      >
        <Info size={18} color={colors.icon} strokeWidth={iconStrokeWidth} />
        <Text style={[styles.noticeText, { color: colors.text }]}>{noneListedNoticeTr}</Text>
      </View>
    );
  }

  const Icon = getAllergenIcon(warning.allergen.iconName);
  const tierText = TIER_LABEL[effectiveTier];

  if (compact) {
    return (
      <View
        style={[styles.compact, { backgroundColor: colors.bg, borderColor: colors.border }]}
        accessible
        accessibilityLabel={`${warning.allergen.shortNameTr}, olası alerjen, ${tierText}`}
      >
        <Icon size={14} color={colors.icon} strokeWidth={iconStrokeWidth} />
        <Text style={[styles.compactText, { color: colors.text }]} numberOfLines={1}>
          {warning.allergen.shortNameTr}
          {effectiveTier === 'source_variant' ? ' (değişken)' : ''}
        </Text>
      </View>
    );
  }

  const triggers = warning.triggerIngredientsTr.join(', ');
  return (
    <View
      style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.border }]}
      accessible
      accessibilityLabel={`${warning.allergen.nameTr}, ${tierText}${triggers ? `, kaynak malzeme: ${triggers}` : ''}`}
    >
      <View style={styles.cardHead}>
        <Icon size={20} color={colors.icon} strokeWidth={iconStrokeWidth} />
        <View style={styles.cardTexts}>
          <Text style={[styles.name, { color: colors.text }]}>{warning.allergen.nameTr}</Text>
          {triggers ? (
            <Text style={[styles.meta, { color: colors.text }]}>{`Kaynak malzeme: ${triggers}`}</Text>
          ) : null}
        </View>
        <View style={[styles.tierTag, { borderColor: colors.border }]}>
          <Text style={[styles.tierText, { color: colors.text }]}>{tierText}</Text>
        </View>
      </View>
      {warning.discrepancyNoteTr ? (
        <Text style={[styles.note, { color: colors.text }]}>{warning.discrepancyNoteTr}</Text>
      ) : null}
      {showContributions && warning.contributions.length > 0 ? (
        <View style={[styles.contribBox, { borderTopColor: colors.border }]}>
          {warning.contributions.map((c) => (
            <Text key={`${c.dishId}-${c.certaintyType}`} style={[styles.contribLine, { color: colors.text }]}>
              {`${c.dishNameTr} olasılığından (${CERTAINTY_LABEL[c.certaintyType]})`}
              {c.triggerIngredientsTr.length > 0 ? ` · ${c.triggerIngredientsTr.join(', ')}` : ''}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  noticeBox: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.card,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  noticeText: { ...typography.body, flex: 1, flexShrink: 1 },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.badge,
    borderWidth: 1,
    maxWidth: '100%',
    flexShrink: 1,
  },
  compactText: { ...typography.caption, flexShrink: 1 },
  card: {
    padding: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    gap: spacing.sm,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  cardTexts: { flex: 1, flexShrink: 1, gap: 2 },
  name: { ...typography.sectionTitle, fontSize: 15, lineHeight: 20 },
  meta: { ...typography.bodyMedium },
  tierTag: {
    borderWidth: 1,
    borderRadius: radii.badge,
    paddingHorizontal: 6,
    paddingVertical: 2,
    flexShrink: 0,
  },
  tierText: { ...typography.caption },
  note: { ...typography.bodyMedium },
  contribBox: { borderTopWidth: 1, paddingTop: spacing.sm, gap: 2 },
  contribLine: { ...typography.caption },
});
