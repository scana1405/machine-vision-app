import { StyleSheet, Text, View } from 'react-native';
import { Info } from 'lucide-react-native';
import { ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { iconStrokeWidth, radii, spacing } from '../../theme/tokens';
import { resultsDisclaimerTr } from '../../theme/brand';

interface DisclaimerFooterProps {
  variant?: 'full' | 'compact';
}

/** Her sonuç ekranında zorunlu kalıcı bilgilendirme notu. */
export function DisclaimerFooter({ variant = 'full' }: DisclaimerFooterProps) {
  if (variant === 'compact') {
    return (
      <Text style={styles.compact} accessibilityRole="text">
        {resultsDisclaimerTr}
      </Text>
    );
  }
  return (
    <View style={styles.box} accessible accessibilityLabel={resultsDisclaimerTr}>
      <Info size={16} color={ink.secondary} strokeWidth={iconStrokeWidth} />
      <Text style={styles.text}>{resultsDisclaimerTr}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.card,
    backgroundColor: surfaces.cardSubtle,
    alignItems: 'flex-start',
  },
  text: { ...typography.caption, color: ink.secondary, flex: 1, flexShrink: 1 },
  compact: { ...typography.caption, color: ink.muted },
});
