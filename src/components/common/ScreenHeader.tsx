import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { ink } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { screenPaddingX, spacing, touchTarget } from '../../theme/tokens';
import { IconButton } from './IconButton';

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
}

/** Alt ekranlar için editöryel başlık çubuğu. */
export function ScreenHeader({ title, subtitle, onBack, right }: ScreenHeaderProps) {
  return (
    <View style={styles.container}>
      {onBack ? (
        <View style={styles.side}>
          <IconButton icon={ArrowLeft} onPress={onBack} accessibilityLabel="Geri dön" />
        </View>
      ) : null}
      <View style={styles.titleBlock}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget + spacing.md,
    paddingHorizontal: screenPaddingX - spacing.sm,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  side: { marginRight: spacing.xs },
  titleBlock: { flex: 1, flexShrink: 1, paddingLeft: spacing.sm },
  title: { ...typography.dishTitle, color: ink.primary },
  subtitle: { ...typography.caption, color: ink.secondary, marginTop: 2 },
  right: { flexDirection: 'row', alignItems: 'center' },
});
