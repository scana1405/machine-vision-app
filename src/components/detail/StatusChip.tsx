import { StyleSheet, Text, View } from 'react-native';
import { ScanSearch, GitCompare, HelpCircle } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { decisionColors } from '../../theme/colors';
import { fontFamilies, typography } from '../../theme/typography';
import { iconStrokeWidth, radii, spacing } from '../../theme/tokens';
import type { DecisionState } from '../../types/decision';

const META: Record<DecisionState, { Icon: LucideIcon; label: string }> = {
  CONFIDENT: { Icon: ScanSearch, label: 'Kesin eşleşme' },
  AMBIGUOUS: { Icon: GitCompare, label: 'Kararsız' },
  UNKNOWN_WITH_CATEGORY: { Icon: HelpCircle, label: 'Tanınamadı' },
  UNKNOWN: { Icon: HelpCircle, label: 'Tanınamadı' },
};

/** Model karar durumu çipi (ikon + metin + renk). Alerjen güvenliği anlamına GELMEZ. */
export function StatusChip({ state }: { state: DecisionState }) {
  const { Icon, label } = META[state];
  const c = decisionColors[state];
  return (
    <View
      style={[styles.chip, { backgroundColor: c.bg, borderColor: c.border }]}
      accessible
      accessibilityLabel={`Model karar durumu: ${label}`}
    >
      <Icon size={14} color={c.text} strokeWidth={iconStrokeWidth} />
      <Text style={[styles.text, { color: c.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.badge,
    borderWidth: 1,
  },
  text: { ...typography.caption, fontFamily: fontFamilies.sansBold },
});
