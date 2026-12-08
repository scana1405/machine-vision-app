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

/** 0..1 arası güveni tam sayıya yuvarlamadan yüzdeye çevirir (örn. 0.9956 -> "99.56", 0.96 -> "96"). */
export function formatConfidencePct(value: number): string {
  const clamped = Math.max(0, Math.min(1, value));
  const scaled = Math.trunc(clamped * 10000) / 100;
  return Number.isInteger(scaled) ? String(scaled) : scaled.toFixed(2).replace(/0+$/, '');
}

/** Monospaced güven göstergesi: "%99.56". */
export function ConfidenceMetric({ value, label, tone = 'default' }: ConfidenceMetricProps) {
  const pct = formatConfidencePct(value);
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
