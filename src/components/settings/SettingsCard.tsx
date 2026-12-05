import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { cardPadding, hairline, radii, spacing } from '../../theme/tokens';

export interface SettingsCardProps {
  title: string;
  description?: string;
  emphasized?: boolean;
  children: ReactNode;
}

/** Ayarlar bölümleri için hairline kenarlıklı düz kart. */
export function SettingsCard({ title, description, emphasized = false, children }: SettingsCardProps) {
  return (
    <View style={[styles.card, emphasized && styles.emphasized]}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: surfaces.card,
    borderRadius: radii.card,
    borderWidth: hairline,
    borderColor: surfaces.border,
    padding: cardPadding,
    gap: spacing.md,
  },
  emphasized: { borderColor: surfaces.borderStrong, borderWidth: 1.5 },
  title: { ...typography.sectionTitle, color: ink.primary },
  description: { ...typography.body, color: ink.secondary, flexShrink: 1 },
});
