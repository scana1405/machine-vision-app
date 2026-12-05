import { StyleSheet, Text, View } from 'react-native';
import { Info } from 'lucide-react-native';
import { ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { cardPadding, hairline, iconStrokeWidth, radii, spacing } from '../../theme/tokens';
import { captureHintTr } from '../../theme/brand';

/** Çekim ipucu kutusu (nötr taş zemin). */
export function CaptureHintCard() {
  return (
    <View style={styles.card} accessible accessibilityLabel={`İpucu: ${captureHintTr}`}>
      <Info size={18} color={ink.secondary} strokeWidth={iconStrokeWidth} />
      <Text style={styles.text}>{captureHintTr}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: cardPadding,
    borderRadius: radii.card,
    backgroundColor: surfaces.cardSubtle,
    borderWidth: hairline,
    borderColor: surfaces.border,
  },
  text: { ...typography.bodyMedium, color: ink.secondary, flex: 1, flexShrink: 1 },
});
