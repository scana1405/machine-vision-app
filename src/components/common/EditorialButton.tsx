import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { brand, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { buttonHeights, hairline, iconStrokeWidth, radii, spacing, touchTarget } from '../../theme/tokens';

export interface EditorialButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  icon?: LucideIcon;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  testID?: string;
  fullWidth?: boolean;
}

const HEIGHTS = {
  primary: buttonHeights.primary,
  secondary: buttonHeights.secondary,
  ghost: touchTarget,
} as const;

/** Editöryel, düz yüzeyli buton (gölge/gradyan yok). */
export function EditorialButton({
  label,
  onPress,
  variant = 'primary',
  icon: Icon,
  disabled = false,
  loading = false,
  accessibilityHint,
  testID,
  fullWidth = true,
}: EditorialButtonProps) {
  const inactive = disabled || loading;
  const textColor = variant === 'primary' ? ink.inverse : variant === 'ghost' ? brand.primary : ink.primary;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        { minHeight: HEIGHTS[variant] },
        fullWidth ? styles.full : styles.auto,
        variant === 'primary' && { backgroundColor: pressed ? brand.primaryPressed : brand.primary },
        variant === 'secondary' && styles.secondary,
        variant === 'secondary' && pressed && { backgroundColor: surfaces.cardSubtle },
        variant === 'ghost' && pressed && { backgroundColor: brand.primaryTint },
        inactive && styles.disabled,
      ]}
    >
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator size="small" color={variant === 'primary' ? ink.inverse : brand.primary} />
        ) : Icon ? (
          <Icon size={20} color={textColor} strokeWidth={iconStrokeWidth} />
        ) : null}
        <Text style={[styles.label, { color: textColor }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radii.button,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  full: { alignSelf: 'stretch' },
  auto: { alignSelf: 'flex-start' },
  secondary: {
    backgroundColor: surfaces.card,
    borderWidth: hairline,
    borderColor: surfaces.borderStrong,
  },
  disabled: { opacity: 0.5 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  label: {
    ...typography.sectionTitle,
    flexShrink: 1,
    textAlign: 'center',
  },
});
