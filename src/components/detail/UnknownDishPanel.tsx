import { StyleSheet, Text, View } from 'react-native';
import { HelpCircle, ShieldAlert } from 'lucide-react-native';
import { ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { iconStrokeWidth, radii, spacing } from '../../theme/tokens';
import {
  staffConsultationTr,
  unknownBodyTr,
  unknownGuidanceTitleTr,
  unknownTitleTr,
  unknownWithCategoryBodyTr,
  unknownWithCategoryTitleTr,
} from '../../theme/brand';
import { UPPER_CATEGORY_LABELS_TR } from '../../types/taxonomy';
import type { AnalyzedRegion } from '../../types/analysis';
import { CategoryEyebrow } from '../common/CategoryEyebrow';
import { EditorialButton } from '../common/EditorialButton';

interface UnknownDishPanelProps {
  region: AnalyzedRegion;
  onRetake: () => void;
}

/** Durum 3 / 4 — UNKNOWN_WITH_CATEGORY ve UNKNOWN: alerjen listesi YOK, personel yönlendirmesi zorunlu. */
export function UnknownDishPanel({ region, onRetake }: UnknownDishPanelProps) {
  const category = region.upperCategory ? UPPER_CATEGORY_LABELS_TR[region.upperCategory] : undefined;
  const withCategory = region.state === 'UNKNOWN_WITH_CATEGORY' && category !== undefined;

  return (
    <View style={styles.root}>
      <View style={styles.titleBlock}>
        <CategoryEyebrow categoryId={withCategory ? region.upperCategory : null} />
        <Text style={styles.title}>
          {withCategory && category ? unknownWithCategoryTitleTr(category.nameTr) : unknownTitleTr}
        </Text>
      </View>

      <View style={styles.guidance} accessible accessibilityLabel={`${unknownGuidanceTitleTr}. ${withCategory && category ? unknownWithCategoryBodyTr(category.nameTr) : unknownBodyTr}`}>
        <View style={styles.guidanceHead}>
          {withCategory ? (
            <HelpCircle size={22} color={ink.secondary} strokeWidth={iconStrokeWidth} />
          ) : (
            <ShieldAlert size={22} color={ink.secondary} strokeWidth={iconStrokeWidth} />
          )}
          <Text style={styles.guidanceTitle}>{unknownGuidanceTitleTr}</Text>
        </View>
        <Text style={styles.body}>
          {withCategory && category ? unknownWithCategoryBodyTr(category.nameTr) : unknownBodyTr}
        </Text>
        <Text style={styles.staff}>{staffConsultationTr}</Text>
      </View>

      {!withCategory ? (
        <EditorialButton
          label="Daha net bir açıdan yeniden çekin"
          variant="secondary"
          onPress={onRetake}
          fullWidth
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  titleBlock: { gap: 2 },
  title: { ...typography.dishTitle, color: ink.primary },
  guidance: {
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radii.card,
    backgroundColor: surfaces.cardSubtle,
    borderWidth: 1,
    borderColor: surfaces.borderStrong,
  },
  guidanceHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  guidanceTitle: { ...typography.sectionTitle, color: ink.primary, flex: 1, flexShrink: 1 },
  body: { ...typography.body, color: ink.secondary },
  staff: { ...typography.bodyMedium, color: ink.primary },
});
