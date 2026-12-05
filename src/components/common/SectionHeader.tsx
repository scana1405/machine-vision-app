import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ink } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/tokens';

interface SectionHeaderProps {
  title: string;
  eyebrow?: string;
  right?: ReactNode;
}

/** Bölüm başlığı: isteğe bağlı kaş metni, sectionTitle başlığı ve sağ aksiyon alanı. */
export function SectionHeader({ title, eyebrow, right }: SectionHeaderProps) {
  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        {eyebrow ? (
          <Text style={styles.eyebrow} numberOfLines={1}>
            {eyebrow.toLocaleUpperCase('tr-TR')}
          </Text>
        ) : null}
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  texts: { flex: 1, flexShrink: 1 },
  right: { flexShrink: 0 },
  eyebrow: { ...typography.eyebrow, color: ink.muted, marginBottom: 2 },
  title: { ...typography.sectionTitle, color: ink.primary, flexShrink: 1 },
});
