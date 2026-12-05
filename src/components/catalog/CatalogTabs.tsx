import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { brand, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { hairline, radii, spacing, touchTarget } from '../../theme/tokens';

export type CatalogTabId = 'dishes' | 'tgk';

const TABS: readonly { id: CatalogTabId; label: string }[] = [
  { id: 'dishes', label: 'Yemekler ve Reçeteler' },
  { id: 'tgk', label: 'TGK 14 Alerjen Grubu' },
];

interface CatalogTabsProps {
  value: CatalogTabId;
  onChange: (id: CatalogTabId) => void;
}

/** İki sekmeli segment (erişilebilir tablist). */
export function CatalogTabs({ value, onChange }: CatalogTabsProps) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {TABS.map((t) => {
        const selected = t.id === value;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={t.label}
            onPress={() => {
              if (!selected) {
                void Haptics.selectionAsync();
                onChange(t.id);
              }
            }}
            style={[styles.tab, selected && styles.selected]}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  tab: {
    flex: 1,
    minHeight: touchTarget + 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.button,
    borderWidth: hairline,
    borderColor: surfaces.border,
    backgroundColor: surfaces.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { borderColor: brand.primary, borderWidth: 2, backgroundColor: brand.primaryTint },
  label: { ...typography.bodyMedium, color: ink.secondary, textAlign: 'center' },
  labelSelected: { color: brand.primary, fontFamily: typography.sectionTitle.fontFamily },
});
