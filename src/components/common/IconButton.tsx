import { Pressable, StyleSheet } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ink, surfaces } from '../../theme/colors';
import { iconStrokeWidth, touchTarget } from '../../theme/tokens';

export interface IconButtonProps {
  icon: LucideIcon;
  onPress: () => void;
  accessibilityLabel: string;
  tone?: 'default' | 'inverse';
  /** İkon boyutu (px). Varsayılan 22. */
  size?: number;
  disabled?: boolean;
}

/** 44×44 dokunma alanlı, yalnızca ikonlu sade buton. */
export function IconButton({
  icon: Icon,
  onPress,
  accessibilityLabel,
  tone = 'default',
  size = 22,
  disabled = false,
}: IconButtonProps) {
  const color = tone === 'inverse' ? ink.inverse : ink.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.base,
        pressed && (tone === 'inverse' ? styles.pressedInverse : styles.pressed),
        disabled && styles.disabled,
      ]}
    >
      <Icon size={size} color={color} strokeWidth={iconStrokeWidth} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: surfaces.cardSubtle },
  pressedInverse: { opacity: 0.6 },
  disabled: { opacity: 0.4 },
});
