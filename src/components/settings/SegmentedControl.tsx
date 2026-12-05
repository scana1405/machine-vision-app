import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { brand, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { hairline, radii, spacing, touchTarget } from '../../theme/tokens';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

/** Üç segmentli radyo benzeri seçim kontrolü. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={opt.label}
            onPress={() => {
              if (!selected) {
                void Haptics.selectionAsync();
                onChange(opt.value);
              }
            }}
            style={({ pressed }) => [
              styles.segment,
              selected && styles.selected,
              pressed && !selected && styles.pressed,
            ]}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  segment: {
    flex: 1,
    minHeight: touchTarget + 4,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radii.button,
    borderWidth: hairline,
    borderColor: surfaces.border,
    backgroundColor: surfaces.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { borderColor: brand.primary, borderWidth: 2, backgroundColor: brand.primaryTint },
  pressed: { backgroundColor: surfaces.cardSubtle },
  label: { ...typography.caption, color: ink.secondary, textAlign: 'center' },
  labelSelected: { color: brand.primary, fontFamily: typography.sectionTitle.fontFamily },
});
