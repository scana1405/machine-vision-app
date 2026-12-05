import { StyleSheet, Text, View } from 'react-native';
import { ink } from '../../theme/colors';
import { typography } from '../../theme/typography';

interface ConfidenceMetricProps {
  /** 0..1 */
  value: number;
  /** Değerin önünde küçük açıklama (örn. "güven"). */
  label?: string;
  tone?: 'default' | 'inverse';
}

/** Monospaced güven göstergesi: "%94". */
export function ConfidenceMetric({ value, label, tone = 'default' }: ConfidenceMetricProps) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const color = tone === 'inverse' ? ink.inverse : ink.primary;
  const labelColor = tone === 'inverse' ? ink.inverse : ink.muted;
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label ? `${label} ` : ''}yüzde ${pct}`}>
      {label ? <Text style={[styles.label, { color: labelColor }]}>{label}</Text> : null}
      <Text style={[styles.value, { color }]}>{`%${pct}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  label: { ...typography.caption },
  value: { ...typography.monoMetric },
});
