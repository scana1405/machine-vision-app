import { StyleSheet, Text, View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { brand, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { hairline, spacing } from '../../theme/tokens';
import { IconButton } from '../common/IconButton';

export interface ThresholdRowProps {
  nameTr: string;
  symbol: string;
  descriptionTr: string;
  value: number;
  defaultValue: number;
  /** Yeni değeri uygular; geçersizse satır içi hata metinleri döner. */
  onChange: (next: number) => string[];
  errorsTr?: string[];
}

const STEP = 0.01;
const round2 = (v: number): number => Math.round(v * 100) / 100;

/** Tek bir karar eşiği için ad, sembol, açıklama ve − / + ayarlayıcı. */
export function ThresholdRow({
  nameTr,
  symbol,
  descriptionTr,
  value,
  defaultValue,
  onChange,
  errorsTr,
}: ThresholdRowProps) {
  const step = (dir: 1 | -1): void => {
    const next = Math.min(1, Math.max(0, round2(value + dir * STEP)));
    if (next === round2(value)) return;
    void Haptics.selectionAsync();
    onChange(next);
  };
  const changed = round2(value) !== round2(defaultValue);

  return (
    <View style={styles.row}>
      <View style={styles.head}>
        <View style={styles.names}>
          <Text style={styles.name}>{nameTr}</Text>
          <Text style={styles.symbol}>{symbol}</Text>
        </View>
        <View style={styles.stepper}>
          <IconButton
            icon={Minus}
            size={18}
            onPress={() => step(-1)}
            disabled={value <= 0}
            accessibilityLabel={`${nameTr} değerini azalt`}
          />
          <Text style={styles.value} accessibilityLabel={`${nameTr}: ${value.toFixed(2)}`}>
            {value.toFixed(2)}
          </Text>
          <IconButton
            icon={Plus}
            size={18}
            onPress={() => step(1)}
            disabled={value >= 1}
            accessibilityLabel={`${nameTr} değerini artır`}
          />
        </View>
      </View>
      <Text style={styles.desc}>{descriptionTr}</Text>
      {changed ? <Text style={styles.defaultNote}>varsayılan: {defaultValue.toFixed(2)}</Text> : null}
      {errorsTr?.map((e) => (
        <Text key={e} style={styles.error} accessibilityLiveRegion="polite">
          {e}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.xs,
    paddingTop: spacing.md,
    borderTopWidth: hairline,
    borderTopColor: surfaces.border,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  names: { flex: 1, flexShrink: 1 },
  name: { ...typography.bodyMedium, color: ink.primary },
  symbol: { ...typography.monoMetric, color: ink.secondary },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  value: { ...typography.monoMetric, color: ink.primary, minWidth: 44, textAlign: 'center' },
  desc: { ...typography.caption, color: ink.secondary, flexShrink: 1 },
  defaultNote: { ...typography.monoMetric, fontSize: 11, color: ink.muted },
  error: { ...typography.caption, color: brand.primaryPressed },
});
