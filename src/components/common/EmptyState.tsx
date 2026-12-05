import { StyleSheet, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { hairline, iconStrokeWidth, radii, screenPaddingX, spacing } from '../../theme/tokens';
import { EditorialButton } from './EditorialButton';

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}

/** Sade boş/izin durumu: çizgisel ikon, başlık, açıklama ve isteğe bağlı eylem. */
export function EmptyState({ icon: Icon, title, body, action }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <View style={styles.iconWrap}>
        <Icon size={28} color={ink.secondary} strokeWidth={iconStrokeWidth} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      {action ? (
        <View style={styles.action}>
          <EditorialButton label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingHorizontal: screenPaddingX,
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: radii.card,
    backgroundColor: surfaces.cardSubtle,
    borderWidth: hairline,
    borderColor: surfaces.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: { ...typography.dishTitle, color: ink.primary, textAlign: 'center' },
  body: { ...typography.body, color: ink.secondary, textAlign: 'center', flexShrink: 1 },
  action: { alignSelf: 'stretch', marginTop: spacing.md },
});
